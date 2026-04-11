import React, { useState } from 'react';
import { ClipboardList, Plus, Loader2, X, ChevronRight, PackageCheck, Trash2, ChevronDown, ChevronUp, ImageIcon } from 'lucide-react';
import { useOrderManagement } from '../../hooks/useOrderManagement';
import OrderDetailModal from './OrderDetailModal';
import { MARD_PALETTE } from '../../constants/colors';

const OrderTab = ({ supabase, roomKey, inventory, syncInventoryData, logInventoryAction, showToast, setDialog }) => {
    const { orders, isLoadingOrders, analyzeImagesBatch, createOrder, updateOrderTasks, deleteOrder } = useOrderManagement(supabase, roomKey, showToast);
    
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null); 

    const [customerName, setCustomerName] = useState('');
    const [aiProvider, setAiProvider] = useState(() => localStorage.getItem('perler-ai-provider') || 'zhipu');
    
    const [analyzeProgress, setAnalyzeProgress] = useState(null); 
    const [tempSubTasks, setTempSubTasks] = useState([]); 
    
    const [isCreatingOrder, setIsCreatingOrder] = useState(false);
    const [expandedTaskIds, setExpandedTaskIds] = useState([]);

    // =========================================================================
    // 🚀 方案一：历史“肥胖”数据清洗脚本 (洗完数据后可安全删除此段代码)
    // =========================================================================
    const [isMigrating, setIsMigrating] = useState(false);
    
    const runLegacyDataMigration = async () => {
        if (!window.confirm("确定要深度清洗历史订单数据吗？\n⚠️ 这一次我们将采取更严格的扫描模式，只要图片超过 50KB 就会被强制压缩！\n(请在电脑端运行)")) return;
        setIsMigrating(true);
        let successCount = 0;

        try {
            // 极速压缩器：放宽条件，专治漏网之鱼
            const compressBase64 = (dataUrl) => {
                return new Promise((resolve) => {
                    // 只要大于 50KB (约 50000 字符) 统统抓来压缩
                    if (!dataUrl || !dataUrl.startsWith('data:image') || dataUrl.length < 50000) {
                        return resolve(dataUrl);
                    }
                    const img = new Image();
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        let width = img.width;
                        let height = img.height;
                        // 强制缩放到 300px 宽度以内
                        if (width > 300) { 
                            height = Math.round((height * 300) / width); 
                            width = 300; 
                        }
                        canvas.width = width; 
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, width, height);
                        // 转为 webp 极限压缩
                        resolve(canvas.toDataURL('image/webp', 0.6));
                    };
                    img.onerror = () => resolve(dataUrl);
                    img.src = dataUrl;
                });
            };

            // 遍历所有订单
            for (let i = 0; i < orders.length; i++) {
                const order = orders[i];
                let needsUpdate = false;
                const newTasks = [];

                if (!order.sub_tasks) continue;

                // 挨个检查订单里的每一张图纸
                for (const task of order.sub_tasks) {
                    // 如果单张图片大于 50000 字符，就执行压缩
                    if (task.image && task.image.length > 50000) {
                        const compressedImage = await compressBase64(task.image);
                        newTasks.push({ ...task, image: compressedImage });
                        needsUpdate = true; // 标记这单被改过了
                    } else {
                        newTasks.push(task); // 没超标的直接放行
                    }
                }

                // 只要这个订单里有任意一张图被压缩了，就整体更新回数据库
                if (needsUpdate) {
                    await supabase.from('perler_orders').update({ sub_tasks: newTasks }).eq('id', order.id);
                    successCount++;
                }
            }
            showToast(`🎉 深度清洗完毕！共为 ${successCount} 个订单成功瘦身。`);
            setTimeout(() => window.location.reload(), 1500); 
        } catch (error) {
            console.error(error);
            showToast("⚠️ 清洗过程出错，请检查网络");
        } finally {
            setIsMigrating(false);
        }
    };
    // =========================================================================

    const handleFilesSelect = async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        
        setAnalyzeProgress({ current: 0, total: files.length, fileName: '准备中...', status: 'starting' });
        
        const results = await analyzeImagesBatch(files, aiProvider, (progress) => {
            setAnalyzeProgress(progress);
        });
        
        setTempSubTasks(results);
        setAnalyzeProgress(null);
        e.target.value = null; 
        
        setExpandedTaskIds([]);
    };

    const toggleTaskExpand = (taskId) => {
        setExpandedTaskIds(prev => 
            prev.includes(taskId) ? prev.filter(id => id !== taskId) : [...prev, taskId]
        );
    };

    const handleUpdateTaskItem = (taskId, itemIndex, field, value) => {
        setTempSubTasks(prev => prev.map(task => {
            if (task.id !== taskId) return task;
            const newItems = [...task.items];
            if (field === 'id') newItems[itemIndex].id = value.toUpperCase();
            if (field === 'count') newItems[itemIndex].count = parseInt(value, 10) || 0;
            return { ...task, items: newItems };
        }));
    };

    const handleRemoveTaskItem = (taskId, itemIndex) => {
        setTempSubTasks(prev => prev.map(task => {
            if (task.id !== taskId) return task;
            const newItems = [...task.items];
            newItems.splice(itemIndex, 1);
            return { ...task, items: newItems };
        }));
    };

    const handleAddTaskItem = (taskId) => {
        setTempSubTasks(prev => prev.map(task => {
            if (task.id !== taskId) return task;
            return { ...task, items: [...task.items, { id: '', count: 0 }] };
        }));
    };

    const handleRemoveTask = (taskId) => {
        setTempSubTasks(prev => prev.filter(task => task.id !== taskId));
        setExpandedTaskIds(prev => prev.filter(id => id !== taskId)); 
    };

    const handleConfirmCreate = async () => {
        if (isCreatingOrder) return;
        if (!customerName.trim()) return showToast("⚠️ 请填写订单/客户名称");
        if (tempSubTasks.length === 0) return showToast("⚠️ 请先上传图纸解析色号");
        
        const cleanedTasks = tempSubTasks.map(task => {
            const validItems = task.items.filter(item => item.id && MARD_PALETTE.some(c => c.id === item.id) && item.count > 0);
            return { ...task, items: validItems };
        });

        const hasEmptyTasks = cleanedTasks.some(task => task.items.length === 0);
        if (hasEmptyTasks) {
            return showToast("⚠️ 有图纸未包含任何有效色号，请检查校对列表！");
        }
        
        setIsCreatingOrder(true);
        try {
            const success = await createOrder(customerName, cleanedTasks);
            if (success) {
                setIsCreateModalOpen(false);
                setCustomerName('');
                setTempSubTasks([]);
                setExpandedTaskIds([]);
            }
        } finally {
            setIsCreatingOrder(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* 顶部区域 */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 flex items-center flex-wrap gap-2">
                        <ClipboardList className="w-6 h-6 text-indigo-500 shrink-0" /> 
                        接单与算料
                        {/* 🚀 洗数据临时按钮 */}
                        <button 
                            onClick={runLegacyDataMigration} 
                            disabled={isMigrating}
                            className="ml-2 text-[10px] md:text-xs bg-red-50 text-red-600 px-3 py-1 rounded-full font-bold hover:bg-red-100 transition-colors disabled:opacity-50 border border-red-200"
                        >
                            {isMigrating ? '🔄 正在疯狂压缩中...' : '🧹 清洗历史肥胖订单'}
                        </button>
                    </h2>
                    <p className="text-sm text-slate-500 mt-1">批量解析图纸汇总用料，智能跟踪进度并自动扣减库存</p>
                </div>
                <button 
                    onClick={() => setIsCreateModalOpen(true)}
                    className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center justify-center hover:bg-indigo-700 shadow-md transition-colors shrink-0"
                >
                    <Plus className="w-5 h-5 mr-1" /> 新建接单记录
                </button>
            </div>

            {/* 订单列表展示区 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {isLoadingOrders ? (
                    <div className="col-span-full py-12 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500" /></div>
                ) : orders.length === 0 ? (
                    <div className="col-span-full py-16 flex flex-col items-center justify-center text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                        <PackageCheck className="w-12 h-12 mb-3 text-slate-300" />
                        <p>目前还没有接单记录，点击右上角新建一个吧！</p>
                    </div>
                ) : (
                    orders.map(order => {
                        const completedCount = order.sub_tasks.filter(t => t.is_completed).length;
                        const totalCount = order.sub_tasks.length;
                        const progress = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

                        return (
                            <div 
                                key={order.id} 
                                onClick={() => setSelectedOrder(order)}
                                className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-300 transition-all cursor-pointer group flex flex-col"
                            >
                                <div className="flex justify-between items-start mb-3">
                                    <h3 className="font-bold text-lg text-slate-800 line-clamp-1 pr-2">{order.customer_name}</h3>
                                    {order.status === 'completed' ? (
                                        <span className="shrink-0 px-2 py-0.5 bg-green-100 text-green-700 text-[10px] rounded font-bold">已完结</span>
                                    ) : (
                                        <span className="shrink-0 px-2 py-0.5 bg-amber-100 text-amber-700 text-[10px] rounded font-bold">进行中</span>
                                    )}
                                </div>
                                <div className="text-sm text-slate-500 mb-4 flex-1">包含 {totalCount} 张图纸</div>
                                <div className="mt-auto">
                                    <div className="flex justify-between text-xs font-bold text-slate-500 mb-1">
                                        <span>进度</span><span>{completedCount}/{totalCount}</span>
                                    </div>
                                    <div className="w-full bg-slate-100 rounded-full h-2 mb-4 overflow-hidden">
                                        <div className={`h-2 rounded-full transition-all duration-500 ${order.status === 'completed' ? 'bg-green-500' : 'bg-indigo-500'}`} style={{ width: `${progress}%` }}></div>
                                    </div>
                                    <button className="w-full text-indigo-600 text-sm font-bold bg-indigo-50 group-hover:bg-indigo-100 py-2 rounded-lg flex items-center justify-center transition-colors">
                                        查看详情并扣料 <ChevronRight className="w-4 h-4 ml-1" />
                                    </button>
                                </div>
                            </div>
                        )
                    })
                )}
            </div>

            {/* 新建订单弹窗 */}
            {isCreateModalOpen && (
                <div className="fixed inset-0 z-[1000] bg-slate-900/80 backdrop-blur-sm flex flex-col md:items-center md:justify-center p-0 md:p-4">
                    <div className="bg-white w-full flex-1 md:flex-none md:h-[90vh] max-w-5xl flex flex-col rounded-none md:rounded-2xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-full md:zoom-in-95 duration-300">
                        
                        <div className="p-4 md:p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0 shadow-sm z-10">
                            <h3 className="text-lg font-bold">新建接单记录</h3>
                            <button onClick={() => setIsCreateModalOpen(false)} disabled={isCreatingOrder} className="text-slate-400 hover:text-slate-600 p-1 disabled:opacity-50 bg-slate-100 rounded-full md:bg-transparent"><X /></button>
                        </div>
                        
                        <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 space-y-5 bg-white">
                            
                            <div className="shrink-0 flex flex-col md:flex-row gap-4 md:gap-6">
                                <div className="flex-1">
                                    <label className="block text-sm font-bold mb-1.5">订单/客户名称 <span className="text-red-500">*</span></label>
                                    <input type="text" value={customerName} onChange={e=>setCustomerName(e.target.value)} disabled={isCreatingOrder} placeholder="例如：客户A - 皮卡丘挂件5个" className="w-full border border-slate-300 rounded-xl px-4 py-3 text-sm md:text-base focus:ring-2 focus:ring-indigo-400 font-medium disabled:bg-slate-100 shadow-sm" />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm font-bold mb-1.5">批量上传图纸解析 <span className="text-slate-400 font-normal">(支持多选)</span></label>
                                    {analyzeProgress ? (
                                        <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-xl flex items-center gap-3 h-[50px] shadow-sm">
                                            <Loader2 className="w-5 h-5 animate-spin text-indigo-500 shrink-0" />
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-indigo-700">正在解析第 {analyzeProgress.current} / {analyzeProgress.total} 张</p>
                                                <p className="text-xs text-indigo-400 truncate w-48">{analyzeProgress.fileName}</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex gap-2 h-[50px]">
                                            <label className={`flex-1 border border-indigo-200 bg-indigo-50 text-indigo-600 h-full rounded-xl flex justify-center items-center font-bold text-sm shadow-sm ${isCreatingOrder ? 'opacity-50 cursor-not-allowed' : 'hover:bg-indigo-100 cursor-pointer transition-colors'}`}>
                                                <Plus className="w-4 h-4 mr-1" /> 选择多张图纸
                                                <input type="file" multiple accept="image/*" className="hidden" onChange={handleFilesSelect} disabled={isCreatingOrder} />
                                            </label>
                                            <select value={aiProvider} onChange={e => setAiProvider(e.target.value)} disabled={isCreatingOrder} className="border border-slate-200 rounded-xl px-2 h-full text-sm focus:ring-2 focus:ring-indigo-400 font-medium text-slate-700 w-28 md:w-32 disabled:bg-slate-100 shadow-sm bg-white">
                                                <option value="zhipu">智谱 GLM</option>
                                                <option value="qwen">通义千问</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {tempSubTasks.length > 0 && (
                                <div className="flex flex-col bg-slate-50 border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                                    <div className="p-3 bg-white border-b border-slate-200 flex justify-between items-center shrink-0">
                                        <h4 className="text-sm font-bold text-slate-800 flex items-center flex-wrap gap-2">
                                            <span>👀 人工校对区 ({tempSubTasks.length} 张图)</span>
                                            <span className="text-[10px] md:text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">点击图纸展开编辑色号</span>
                                        </h4>
                                        <button onClick={() => { setTempSubTasks([]); setExpandedTaskIds([]); }} disabled={isCreatingOrder} className="text-xs font-bold text-red-500 hover:text-red-600 bg-red-50 px-3 py-1.5 rounded-lg shrink-0 disabled:opacity-50">清空列表</button>
                                    </div>

                                    <div className="p-3 md:p-4 space-y-3">
                                        {tempSubTasks.map((task) => {
                                            const isExpanded = expandedTaskIds.includes(task.id);
                                            
                                            return (
                                                <div key={task.id} className={`bg-white border rounded-xl shadow-sm flex flex-col overflow-hidden transition-all ${task.error ? 'border-red-300' : (isExpanded ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200 hover:border-indigo-200')}`}>
                                                    
                                                    {/* 卡片头部 (点击展开/收缩) */}
                                                    <div 
                                                        onClick={() => toggleTaskExpand(task.id)}
                                                        className="p-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            {task.image ? (
                                                                <img src={task.image} className="w-10 h-10 md:w-12 md:h-12 object-cover rounded-lg border border-slate-200 shrink-0 shadow-sm" alt="缩略图" />
                                                            ) : (
                                                                <div className="w-10 h-10 md:w-12 md:h-12 bg-slate-100 rounded-lg flex items-center justify-center shrink-0 border border-slate-200"><ImageIcon className="w-5 h-5 text-slate-400"/></div>
                                                            )}
                                                            
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="text-sm font-bold text-slate-800 truncate">{task.name}</span>
                                                                {task.error ? (
                                                                    <span className="text-xs text-red-500 font-bold mt-0.5">⚠️ 解析失败，需手动添加</span>
                                                                ) : (
                                                                    <span className="text-xs text-slate-500 mt-0.5">已提取 <span className="font-bold text-indigo-600">{task.items.length}</span> 种颜色</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        
                                                        <div className="flex items-center gap-2 shrink-0 ml-2">
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); handleRemoveTask(task.id); }} 
                                                                disabled={isCreatingOrder} 
                                                                className="p-1.5 md:p-2 text-slate-400 hover:text-red-500 bg-white hover:bg-red-50 rounded-lg shadow-sm border border-slate-200 shrink-0 disabled:opacity-50 transition-colors"
                                                                title="删除此图"
                                                            >
                                                                <Trash2 className="w-4 h-4"/>
                                                            </button>
                                                            <div className="p-1 text-slate-400">
                                                                {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* 展开内容区 (网格自适应) */}
                                                    {isExpanded && (
                                                        <div className="border-t border-slate-200 bg-slate-50/50 p-3 md:p-4">
                                                            {task.error && <div className="text-xs text-red-500 font-bold mb-3 bg-red-50 p-2 rounded border border-red-100">⚠️ AI 解析失败，请手动添加色号</div>}
                                                            
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 md:gap-3 md:max-h-[300px] md:overflow-y-auto scrollbar-thin">
                                                                {task.items.length === 0 && !task.error && (
                                                                    <div className="col-span-full text-center text-slate-400 py-6 text-sm bg-white rounded-xl border border-dashed border-slate-200">未识别出色号，请手动添加</div>
                                                                )}
                                                                {task.items.map((item, idx) => {
                                                                    const color = MARD_PALETTE.find(c => c.id === item.id);
                                                                    return (
                                                                        <div key={idx} className="flex items-center gap-1.5 md:gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm w-full">
                                                                            <div className="w-6 h-6 rounded border border-slate-300 shrink-0 shadow-inner" style={{backgroundColor: color ? `rgb(${color.rgb.join(',')})` : '#eee'}} />
                                                                            <input 
                                                                                type="text" placeholder="色号" value={item.id} disabled={isCreatingOrder}
                                                                                onChange={(e) => handleUpdateTaskItem(task.id, idx, 'id', e.target.value)} 
                                                                                className="w-14 md:w-16 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-sm font-bold uppercase focus:ring-2 focus:ring-indigo-400 focus:border-transparent outline-none disabled:bg-slate-100 transition-shadow" 
                                                                            />
                                                                            <input 
                                                                                type="number" placeholder="数量" value={item.count || ''} disabled={isCreatingOrder}
                                                                                onChange={(e) => handleUpdateTaskItem(task.id, idx, 'count', e.target.value)} 
                                                                                className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-sm font-medium focus:ring-2 focus:ring-indigo-400 focus:border-transparent outline-none text-center disabled:bg-slate-100 transition-shadow" 
                                                                            />
                                                                            <span className="text-xs text-slate-500 shrink-0 font-medium">颗</span>
                                                                            <button onClick={() => handleRemoveTaskItem(task.id, idx)} disabled={isCreatingOrder} className="p-2 text-slate-400 hover:text-red-500 bg-white hover:bg-red-50 rounded-lg shrink-0 ml-1 transition-colors border border-transparent hover:border-red-100 shadow-sm">
                                                                                <Trash2 className="w-4 h-4" />
                                                                            </button>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                            
                                                            <button onClick={() => handleAddTaskItem(task.id)} disabled={isCreatingOrder} className="mt-3 md:mt-4 w-full py-2.5 border-2 border-dashed border-indigo-200 text-indigo-500 hover:bg-indigo-50 rounded-xl text-sm font-bold flex justify-center items-center transition-colors shrink-0 disabled:opacity-50 disabled:bg-slate-50 bg-white shadow-sm">
                                                                <Plus className="w-4 h-4 mr-1" /> 手动添加一行色号
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            
                            <div className="h-6 md:hidden"></div>
                        </div>

                        <div className="p-4 md:p-5 border-t border-slate-200 bg-white flex justify-end gap-3 shrink-0 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] z-10 pb-safe">
                            <button onClick={() => setIsCreateModalOpen(false)} disabled={isCreatingOrder} className="px-5 py-3 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 text-sm font-bold transition-colors disabled:opacity-50 w-full md:w-auto">取消放弃</button>
                            <button 
                                onClick={handleConfirmCreate} 
                                disabled={tempSubTasks.length === 0 || !!analyzeProgress || isCreatingOrder} 
                                className="w-full md:min-w-[160px] px-5 py-3 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 disabled:from-indigo-400 disabled:to-violet-400 transition-all shadow-lg shadow-indigo-200/50 text-sm flex items-center justify-center"
                            >
                                {isCreatingOrder ? (
                                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> 建单中...</>
                                ) : (
                                    '校对无误，确认建单'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {selectedOrder && (
                <OrderDetailModal 
                    order={orders.find(o => o.id === selectedOrder.id)} 
                    onClose={() => setSelectedOrder(null)}
                    inventory={inventory}
                    syncInventoryData={syncInventoryData}
                    logInventoryAction={logInventoryAction}
                    updateOrderTasks={updateOrderTasks}
                    deleteOrder={deleteOrder}
                    showToast={showToast}
                    setDialog={setDialog}
                />
            )}
        </div>
    );
};

export default OrderTab;