import { useState, useEffect, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';

// 🚀 新增：前端纯本地图片压缩黑科技 (利用 Canvas)
const compressImage = (file, maxWidth, quality = 0.7) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                // 等比例缩小
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // 强制转为 webp 格式以获得极其变态的压缩率
                const dataUrl = canvas.toDataURL('image/webp', quality);
                const base64Raw = dataUrl.split(',')[1];
                resolve({ dataUrl, base64Raw, mimeType: 'image/webp' });
            };
            img.onerror = error => reject(error);
        };
        reader.onerror = error => reject(error);
    });
};

export const useOrderManagement = (supabase, roomKey, showToast) => {
    const [orders, setOrders] = useState([]);
    const [isLoadingOrders, setIsLoadingOrders] = useState(false);

    // 拉取订单数据
    const fetchOrders = useCallback(async () => {
        if (!supabase || !roomKey) return;
        setIsLoadingOrders(true);
        try {
            const { data, error } = await supabase
                .from('perler_orders')
                .select('*')
                .eq('room_key', roomKey)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setOrders(data || []);
        } catch (error) {
            console.error("Fetch orders failed:", error);
            showToast("⚠️ 获取订单列表失败");
        } finally {
            setIsLoadingOrders(false);
        }
    }, [supabase, roomKey, showToast]);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    // 核心逻辑：批量调用 AI 解析图片
    const analyzeImagesBatch = async (files, aiProvider, onProgress) => {
        const results = [];
        
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            onProgress({ current: i + 1, total: files.length, fileName: file.name, status: 'processing' });
            
            try {
                // 🚀 核心优化 1：给大模型看的图 (压缩到 1200px 宽，兼顾看清文字与防请求超载报错)
                const aiImage = await compressImage(file, 1200, 0.8);
                
                // 🚀 核心优化 2：存入数据库用于展示的图 (极限压缩到 300px 宽，仅仅十几 KB，保证秒开)
                const dbThumbnail = await compressImage(file, 300, 0.6);

                const response = await fetch('/api/analyze-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        mimeType: aiImage.mimeType,
                        base64Raw: aiImage.base64Raw, // 发送压缩后的图片给大模型
                        aiProvider
                    })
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

                results.push({
                    id: crypto.randomUUID(),
                    name: file.name,
                    image: dbThumbnail.dataUrl, // 🚀 存入数据库的是极小的缩略图
                    items: validItems,
                    is_completed: false
                });

            } catch (error) {
                console.error(`Error analyzing ${file.name}:`, error);
                onProgress({ current: i + 1, total: files.length, fileName: file.name, status: 'error', error: error.message });
                results.push({
                    id: crypto.randomUUID(),
                    name: file.name,
                    image: '', 
                    items: [],
                    is_completed: false,
                    error: true
                });
            }
        }
        return results;
    };

    // 保存新订单
    const createOrder = async (customerName, subTasks) => {
        if (!supabase || !roomKey) return;
        
        const totalItemsMap = {};
        subTasks.forEach(task => {
            task.items.forEach(item => {
                totalItemsMap[item.id] = (totalItemsMap[item.id] || 0) + item.count;
            });
        });
        
        const totalItems = Object.entries(totalItemsMap).map(([id, count]) => ({ id, count }));

        const newOrder = {
            room_key: roomKey,
            customer_name: customerName,
            status: 'pending',
            total_items: totalItems,
            sub_tasks: subTasks
        };

        try {
            const { data, error } = await supabase.from('perler_orders').insert([newOrder]).select();
            if (error) throw error;
            setOrders(prev => [data[0], ...prev]);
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
            const { error } = await supabase
                .from('perler_orders')
                .update({ sub_tasks: newSubTasks, status: newStatus, updated_at: new Date().toISOString() })
                .eq('id', orderId);
            if (error) throw error;
            
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, sub_tasks: newSubTasks, status: newStatus } : o));
            return true;
        } catch (err) {
            console.error(err);
            showToast("⚠️ 更新订单状态失败");
            return false;
        }
    };

    const deleteOrder = async (orderId) => {
        try {
            const { error } = await supabase.from('perler_orders').delete().eq('id', orderId);
            if(error) throw error;
            setOrders(prev => prev.filter(o => o.id !== orderId));
            showToast("🗑️ 订单已删除");
            return true;
        } catch(err) {
            showToast("⚠️ 删除失败");
            return false;
        }
    }

    return {
        orders, isLoadingOrders, fetchOrders, analyzeImagesBatch, createOrder, updateOrderTasks, deleteOrder
    };
};