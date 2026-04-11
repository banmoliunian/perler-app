import { useState, useEffect, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';

// 🚀 黑科技 1：使用底层对象指针 URL.createObjectURL 替代极慢的 FileReader
const compressImage = (file, maxWidth, quality = 0.7) => {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file); // 瞬间生成本地指针，0毫秒延迟
        const img = new Image();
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

            const dataUrl = canvas.toDataURL('image/webp', quality);
            URL.revokeObjectURL(objectUrl); // 用完立刻销毁内存指针，极致环保
            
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
        let completedCount = 0;
        
        // 初始化进度条
        onProgress({ current: 0, total: files.length, fileName: '多线程引擎已启动...', status: 'starting' });

        // 🚀 黑科技 2 & 3：使用 Promise.all 并发所有的压缩任务和网络请求！
        const processingPromises = files.map(async (file, index) => {
            try {
                // 并行执行两组压缩（AI图与缩略图）
                const [aiImage, dbThumbnail] = await Promise.all([
                    compressImage(file, 1200, 0.8),
                    compressImage(file, 300, 0.6)
                ]);

                // 并行发射 API 请求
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
                
                // 解析 AI 返回的数据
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

                // 更新并发进度条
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
                    image: dbThumbnail.dataUrl, // 存入数据库极小的缩略图
                    items: validItems,
                    is_completed: false,
                    _originalIndex: index // 记录初始顺序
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
                    _originalIndex: index // 记录初始顺序
                };
            }
        });

        // 统一等待所有并发子任务跑完
        const unorderedResults = await Promise.all(processingPromises);
        
        // 由于网络响应有快有慢，为了用户体验，我们强制按照原本选择图片的顺序把结果排好
        unorderedResults.sort((a, b) => a._originalIndex - b._originalIndex);
        unorderedResults.forEach(r => delete r._originalIndex);

        return unorderedResults;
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