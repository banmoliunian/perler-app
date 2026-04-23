import { useState, useEffect, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';

const compressImage = (file, maxWidth, quality = 0.7) => {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file); 
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;

            if (width > maxWidth) {
                height = Math.round((height * maxWidth) / width);
                width = maxWidth;
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            canvas.toBlob((blob) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const dataUrl = reader.result;
                    const base64Raw = dataUrl.split(',')[1];
                    resolve({ dataUrl, base64Raw, blob, mimeType: 'image/webp' });
                };
                reader.readAsDataURL(blob);
                URL.revokeObjectURL(objectUrl);
            }, 'image/webp', quality);
        };
        img.onerror = error => {
            URL.revokeObjectURL(objectUrl);
            reject(error);
        };
        img.src = objectUrl;
    });
};

const asyncPool = async (poolLimit, array, iteratorFn) => {
    const ret = [];
    const executing = [];
    for (const item of array) {
        const p = Promise.resolve().then(() => iteratorFn(item, array));
        ret.push(p);
        if (poolLimit <= array.length) {
            const e = p.then(() => executing.splice(executing.indexOf(e), 1));
            executing.push(e);
            if (executing.length >= poolLimit) {
                await Promise.race(executing);
            }
        }
    }
    return Promise.all(ret);
};

export const useOrderManagement = (supabase, roomKey, showToast) => {
    const [orders, setOrders] = useState([]);
    const [isLoadingOrders, setIsLoadingOrders] = useState(false);
    const [activeTab, setActiveTab] = useState('pending');
    const [globalRevenue, setGlobalRevenue] = useState(0);

    const fetchGlobalRevenue = useCallback(async () => {
        if (!supabase || !roomKey) return;
        try {
            const { data, error } = await supabase.from('perler_orders').select('revenue').eq('room_key', roomKey).eq('status', 'completed');
            if (!error && data) {
                const total = data.reduce((sum, o) => sum + (Number(o.revenue) || 0), 0);
                setGlobalRevenue(total);
            }
        } catch (error) {
            console.error("Fetch revenue failed:", error);
        }
    }, [supabase, roomKey]);

    const fetchOrders = useCallback(async () => {
        if (!supabase || !roomKey) return;
        setIsLoadingOrders(true);
        try {
            const { data, error } = await supabase.from('perler_orders').select('*').eq('room_key', roomKey).eq('status', activeTab).order('created_at', { ascending: false });
            if (error) throw error;
            setOrders(data || []);
        } catch (error) {
            console.error("Fetch orders failed:", error);
            showToast("⚠️ 获取订单列表失败");
        } finally {
            setIsLoadingOrders(false);
        }
    }, [supabase, roomKey, showToast, activeTab]); 

    useEffect(() => { fetchOrders(); }, [fetchOrders]);
    useEffect(() => { fetchGlobalRevenue(); }, [fetchGlobalRevenue]);

    // 🚀 核心改动：现在的 files 变成了包含 { file, cropDataUrl } 的对象数组
    const analyzeImagesBatch = async (filesWithCrop, aiProvider, onProgress) => {
        let completedCount = 0;
        onProgress({ current: 0, total: filesWithCrop.length, fileName: '多线程引擎已启动...', status: 'starting' });

        const mapFilesWithIndex = filesWithCrop.map((item, index) => ({ item, index }));
        
        const unorderedResults = await asyncPool(3, mapFilesWithIndex, async ({ item, index }) => {
            const { file, cropDataUrl } = item;
            try {
                // 原图继续做 300px 的极限压缩当列表头像
                const dbThumbnail = await compressImage(file, 300, 0.6);

                // 拆解图例 Base64
                const mimeType = cropDataUrl.substring(5, cropDataUrl.indexOf(';'));
                const base64Raw = cropDataUrl.split(',')[1];

                // 🚀 仅将图例的 base64 喂给 AI
                const response = await fetch('/api/analyze-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mimeType, base64Raw, aiProvider })
                });

                if (!response.ok) throw new Error(`API 异常: ${response.status}`);
                const data = await response.json();
                
                let cleaned = (data.result || "[]").replace(/<\|.*?\|>/g, '');
                const firstBrace = cleaned.indexOf('{');
                const lastBrace = cleaned.lastIndexOf('}');
                if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) {
                    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
                } else {
                    cleaned = "{}";
                }
                
                const resultObj = JSON.parse(cleaned);
                let parsedItems = Array.isArray(resultObj) ? resultObj : (Array.isArray(resultObj?.items) ? resultObj.items : []);
                
                const validItems = [];
                parsedItems.forEach(item => {
                    const upperId = String(item.id).trim().toUpperCase();
                    if (MARD_PALETTE.some(c => c.id === upperId) && !isNaN(item.count) && item.count > 0) {
                        validItems.push({ id: upperId, count: Number(item.count) });
                    }
                });

                completedCount++;
                onProgress({ current: completedCount, total: filesWithCrop.length, fileName: `正在处理... (${completedCount}/${filesWithCrop.length})`, status: 'processing' });

                return { 
                    id: crypto.randomUUID(), name: file.name, 
                    imagePreview: dbThumbnail.dataUrl, imageBlob: dbThumbnail.blob, 
                    legendImage: cropDataUrl, // 🚀 附带高清图例，供前端弹窗核对
                    items: validItems, is_completed: false, _originalIndex: index 
                };

            } catch (error) {
                console.error(`Error analyzing ${file.name}:`, error);
                completedCount++;
                onProgress({ current: completedCount, total: filesWithCrop.length, fileName: `处理异常 (${completedCount}/${filesWithCrop.length})`, status: 'error', error: error.message });
                return { id: crypto.randomUUID(), name: file.name, imagePreview: '', imageBlob: null, legendImage: '', items: [], is_completed: false, error: true, _originalIndex: index };
            }
        });

        unorderedResults.sort((a, b) => a._originalIndex - b._originalIndex);
        unorderedResults.forEach(r => delete r._originalIndex);
        return unorderedResults;
    };

    const createOrder = async (customerName, subTasks, remarks = '', estimatedShippingTime = '') => {
        if (!supabase || !roomKey) return;
        
        showToast("⏳ 正在安全上传图纸...");

        for (let i = 0; i < subTasks.length; i++) {
            const task = subTasks[i];
            if (task.imageBlob) {
                const filePath = `${roomKey}/${Date.now()}_${task.id}.webp`;
                const { data, error } = await supabase.storage.from('orders').upload(filePath, task.imageBlob, { contentType: 'image/webp' });
                if (!error) {
                    const { data: { publicUrl } } = supabase.storage.from('orders').getPublicUrl(filePath);
                    task.image = publicUrl; 
                } else {
                    console.error("Bucket 上传失败:", error);
                    task.image = ''; 
                }
            } else {
                task.image = task.imagePreview || '';
            }
            
            // 🚀 阅后即焚：极限清理内存字段，绝不往数据库存一点垃圾
            delete task.imageBlob;
            delete task.imagePreview;
            delete task.legendImage; 
        }
        
        const totalItemsMap = {};
        subTasks.forEach(task => {
            task.items.forEach(item => {
                totalItemsMap[item.id] = (totalItemsMap[item.id] || 0) + item.count;
            });
        });
        
        const totalItems = Object.entries(totalItemsMap).map(([id, count]) => ({ id, count }));

        const newOrder = {
            room_key: roomKey, customer_name: customerName, status: 'pending', revenue: 0,
            total_items: totalItems, sub_tasks: subTasks, remarks: remarks, estimated_shipping_time: estimatedShippingTime 
        };

        try {
            showToast("⏳ 正在保存订单数据...");
            const { data, error } = await supabase.from('perler_orders').insert([newOrder]).select();
            if (error) throw error;
            
            if (activeTab === 'pending') setOrders(prev => [data[0], ...prev]);
            showToast("✅ 订单创建成功！");
            return true;
        } catch (error) {
            console.error("Create order failed:", error);
            showToast("⚠️ 创建订单失败");
            return false;
        }
    };

    const updateOrderTasks = async (orderId, newSubTasks, newStatus = 'pending') => {
        try {
            const { error } = await supabase.from('perler_orders').update({ sub_tasks: newSubTasks, status: newStatus, updated_at: new Date().toISOString() }).eq('id', orderId);
            if (error) throw error;
            
            if (newStatus !== activeTab) setOrders(prev => prev.filter(o => o.id !== orderId));
            else setOrders(prev => prev.map(o => o.id === orderId ? { ...o, sub_tasks: newSubTasks, status: newStatus } : o));
            return true;
        } catch (err) {
            showToast("⚠️ 更新订单状态失败");
            return false;
        }
    };

    const updateOrderRevenue = async (orderId, revenue) => {
        try {
            const numRevenue = Number(revenue) || 0;
            const { error } = await supabase.from('perler_orders').update({ revenue: numRevenue, updated_at: new Date().toISOString() }).eq('id', orderId);
            if (error) throw error;
            
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, revenue: numRevenue } : o));
            showToast("💰 收益保存成功！");
            fetchGlobalRevenue();
            return true;
        } catch (err) {
            showToast("⚠️ 保存收益失败");
            return false;
        }
    };

    const deleteOrder = async (orderId) => {
        try {
            const { error } = await supabase.from('perler_orders').delete().eq('id', orderId);
            if(error) throw error;
            setOrders(prev => prev.filter(o => o.id !== orderId));
            showToast("🗑️ 订单已删除");
            if (activeTab === 'completed') fetchGlobalRevenue();
            return true;
        } catch(err) {
            showToast("⚠️ 删除失败");
            return false;
        }
    }

    return {
        orders, isLoadingOrders, fetchOrders, analyzeImagesBatch, createOrder, updateOrderTasks, deleteOrder, updateOrderRevenue,
        activeTab, setActiveTab, globalRevenue
    };
};