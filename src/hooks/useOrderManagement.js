import { useState, useEffect, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';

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
                const base64Data = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = (e) => resolve({ mimeType: file.type, base64Raw: e.target.result.split(',')[1], fullDataUrl: e.target.result });
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                });

                const response = await fetch('/api/analyze-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        mimeType: base64Data.mimeType,
                        base64Raw: base64Data.base64Raw,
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
                    id: crypto.randomUUID(), // 给每个子图纸一个唯一ID
                    name: file.name,
                    image: base64Data.fullDataUrl,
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

    // 🚀 新增：更新订单进度 (扣料后调用)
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

    // 🚀 新增：删除订单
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