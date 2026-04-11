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

            const dataUrl = canvas.toDataURL('image/webp', quality);
            URL.revokeObjectURL(objectUrl); 
            
            const base64Raw = dataUrl.split(',')[1];
            resolve({ dataUrl, base64Raw, mimeType: 'image/webp' });
        };
        img.onerror = error => {
            URL.revokeObjectURL(objectUrl);
            reject(error);
        };
        img.src = objectUrl;
    });
};

export const useOrderManagement = (supabase, roomKey, showToast) => {
    const [orders, setOrders] = useState([]);
    const [isLoadingOrders, setIsLoadingOrders] = useState(false);
    
    // 🚀 新增：管理当前的分类 Tab ('pending' | 'completed')
    const [activeTab, setActiveTab] = useState('pending');
    
    // 🚀 新增：专门存放独立计算出的全局总收益
    const [globalRevenue, setGlobalRevenue] = useState(0);

    // 独立轻量级查询：只查金额那一列，绝不会卡顿
    const fetchGlobalRevenue = useCallback(async () => {
        if (!supabase || !roomKey) return;
        try {
            const { data, error } = await supabase
                .from('perler_orders')
                .select('revenue')
                .eq('room_key', roomKey)
                .eq('status', 'completed');
                
            if (!error && data) {
                const total = data.reduce((sum, o) => sum + (Number(o.revenue) || 0), 0);
                setGlobalRevenue(total);
            }
        } catch (error) {
            console.error("Fetch revenue failed:", error);
        }
    }, [supabase, roomKey]);

    // 核心改造：严格根据 activeTab 查询数据
    const fetchOrders = useCallback(async () => {
        if (!supabase || !roomKey) return;
        setIsLoadingOrders(true);
        try {
            const { data, error } = await supabase
                .from('perler_orders')
                .select('*')
                .eq('room_key', roomKey)
                .eq('status', activeTab) // 🚀 过滤条件：只拿进行中/已完成的
                .order('created_at', { ascending: false });

            if (error) throw error;
            setOrders(data || []);
        } catch (error) {
            console.error("Fetch orders failed:", error);
            showToast("⚠️ 获取订单列表失败");
        } finally {
            setIsLoadingOrders(false);
        }
    }, [supabase, roomKey, showToast, activeTab]); // 依赖中加入 activeTab

    // Tab 切换时自动重新拉取数据
    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    // 页面加载时拉取一次全局收益
    useEffect(() => {
        fetchGlobalRevenue();
    }, [fetchGlobalRevenue]);

    const analyzeImagesBatch = async (files, aiProvider, onProgress) => {
        let completedCount = 0;
        
        onProgress({ current: 0, total: files.length, fileName: '多线程引擎已启动...', status: 'starting' });

        const processingPromises = files.map(async (file, index) => {
            try {
                const [aiImage, dbThumbnail] = await Promise.all([
                    compressImage(file, 1200, 0.8),
                    compressImage(file, 300, 0.6)
                ]);

                const response = await fetch('/api/analyze-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        mimeType: aiImage.mimeType,
                        base64Raw: aiImage.base64Raw,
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

                completedCount++;
                onProgress({ 
                    current: completedCount, 
                    total: files.length, 
                    fileName: `正在高速处理... (${completedCount}/${files.length})`, 
                    status: 'processing' 
                });

                return {
                    id: crypto.randomUUID(),
                    name: file.name,
                    image: dbThumbnail.dataUrl, 
                    items: validItems,
                    is_completed: false,
                    _originalIndex: index 
                };

            } catch (error) {
                console.error(`Error analyzing ${file.name}:`, error);
                completedCount++;
                onProgress({ 
                    current: completedCount, 
                    total: files.length, 
                    fileName: `处理异常 (${completedCount}/${files.length})`, 
                    status: 'error', 
                    error: error.message 
                });
                
                return {
                    id: crypto.randomUUID(),
                    name: file.name,
                    image: '', 
                    items: [],
                    is_completed: false,
                    error: true,
                    _originalIndex: index 
                };
            }
        });

        const unorderedResults = await Promise.all(processingPromises);
        unorderedResults.sort((a, b) => a._originalIndex - b._originalIndex);
        unorderedResults.forEach(r => delete r._originalIndex);

        return unorderedResults;
    };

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
            revenue: 0,
            total_items: totalItems,
            sub_tasks: subTasks
        };

        try {
            const { data, error } = await supabase.from('perler_orders').insert([newOrder]).select();
            if (error) throw error;
            
            // 🚀 如果当前正好在看“进行中”，就插入到最前面；如果正在看“已完结”，后台静默创建即可
            if (activeTab === 'pending') {
                setOrders(prev => [data[0], ...prev]);
            }
            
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
            
            // 🚀 核心优化：如果订单状态发生越界（比如从进行中变成了已完结）
            // 将其从当前的 Tab 列表中自动剔除，实现完美流转！
            if (newStatus !== activeTab) {
                setOrders(prev => prev.filter(o => o.id !== orderId));
            } else {
                setOrders(prev => prev.map(o => o.id === orderId ? { ...o, sub_tasks: newSubTasks, status: newStatus } : o));
            }
            
            return true;
        } catch (err) {
            console.error(err);
            showToast("⚠️ 更新订单状态失败");
            return false;
        }
    };

    const updateOrderRevenue = async (orderId, revenue) => {
        try {
            const numRevenue = Number(revenue) || 0;
            const { error } = await supabase
                .from('perler_orders')
                .update({ revenue: numRevenue, updated_at: new Date().toISOString() })
                .eq('id', orderId);
            if (error) throw error;
            
            setOrders(prev => prev.map(o => o.id === orderId ? { ...o, revenue: numRevenue } : o));
            showToast("💰 收益保存成功！");
            
            // 🚀 保存完刷新一下总金库
            fetchGlobalRevenue();
            return true;
        } catch (err) {
            console.error(err);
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
            
            // 如果删除的是完结的单子，刷新一下总金库避免对不齐
            if (activeTab === 'completed') fetchGlobalRevenue();
            
            return true;
        } catch(err) {
            showToast("⚠️ 删除失败");
            return false;
        }
    }

    return {
        orders, isLoadingOrders, fetchOrders, analyzeImagesBatch, createOrder, updateOrderTasks, deleteOrder, updateOrderRevenue,
        activeTab, setActiveTab, globalRevenue // 🚀 暴露出这三个新变量给前端用
    };
};