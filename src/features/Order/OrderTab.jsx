import React, { useState } from 'react';
import { ClipboardList, Plus, Loader2, X, ChevronRight, PackageCheck, Trash2 } from 'lucide-react';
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
    
    // 🚀 防重复提交：新增建单 Loading 状态
    const [isCreatingOrder, setIsCreatingOrder] = useState(false);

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
    };

    const handleConfirmCreate = async () => {
        // 🚀 防重复提交：如果正在创建中，直接拦截任何多余的点击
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
        
        // 🚀 防重复提交：开启 Loading 状态，锁定按钮
        setIsCreatingOrder(true);
        
        try {
            const success = await createOrder(customerName, cleanedTasks);
            if (success) {
                setIsCreateModalOpen(false);
                setCustomerName('');
                setTempSubTasks([]);
            }
        } finally {
            // 🚀 防重复提交：无论成功还是失败（比如网络断了报错），都必须释放按钮锁定状态
            setIsCreatingOrder(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* 头部区域 */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between md:items-center gap-4">
                <div>
                    <h2 className="text-xl font-bold text-slate-900 flex items-center">
                        <ClipboardList className="w-6 h-6 mr-2 text-indigo-500" /> 接单与算料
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
                                        <span>进度</span>
                                        <span>{completedCount}/{totalCount}</span>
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
                <div className="fixed inset-0 z-[1000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 md:p-4">
                    <div className="bg-white w-full max-w-5xl h-[95vh] md:h-[90vh] flex flex-col rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                        
                        <div className="p-4 md:p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
                            <h3 className="text-lg font-bold">新建接单记录</h3>
                            <button onClick={() => setIsCreateModalOpen(false)} disabled={isCreatingOrder} className="text-slate-400 hover:text-slate-600 p-1 disabled:opacity-50"><X /></button>
                        </div>
                        
                        <div className="flex-1 overflow-hidden flex flex-col p-4 md:p-6 space-y-4">
                            
                            {/* 上半部：基础信息输入 */}
                            <div className="shrink-0 flex flex-col md:flex-row gap-4">
                                <div className="flex-1">
                                    <label className="block text-sm font-bold mb-1.5 md:mb-2">订单/客户名称 <span className="text-red-500">*</span></label>
                                    <input type="text" value={customerName} onChange={e=>setCustomerName(e.target.value)} disabled={isCreatingOrder} placeholder="例如：客户A - 皮卡丘挂件5个" className="w-full border rounded-lg px-3 py-2 md:py-2.5 text-sm md:text-base focus:ring-2 focus:ring-indigo-400 font-medium disabled:bg-slate-100" />
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm font-bold mb-1.5 md:mb-2">批量上传图纸解析 <span className="text-slate-400 font-normal">(支持多选)</span></label>
                                    {analyzeProgress ? (
                                        <div className="bg-indigo-50 border border-indigo-100 p-2 md:p-2.5 rounded-xl flex items-center gap-3">
                                            <Loader2 className="w-5 h-5 animate-spin text-indigo-500 shrink-0" />
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-indigo-700">正在解析第 {analyzeProgress.current} / {analyzeProgress.total} 张</p>
                                                <p className="text-xs text-indigo-400 truncate w-48">{analyzeProgress.fileName}</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex gap-2">
                                            <label className={`flex-1 border border-indigo-200 bg-indigo-50 text-indigo-600 py-2 md:py-2.5 rounded-lg flex justify-center items-center font-bold text-sm ${isCreatingOrder ? 'opacity-50 cursor-not-allowed' : 'hover:bg-indigo-100 cursor-pointer transition-colors'}`}>
                                                <Plus className="w-4 h-4 mr-1" /> 选择多张图纸
                                                <input type="file" multiple accept="image/*" className="hidden" onChange={handleFilesSelect} disabled={isCreatingOrder} />
                                            </label>
                                            <select value={aiProvider} onChange={e => setAiProvider(e.target.value)} disabled={isCreatingOrder} className="border rounded-lg px-2 text-sm focus:ring-2 focus:ring-indigo-400 font-medium text-slate-700 w-28 md:w-32 disabled:bg-slate-100">
                                                <option value="zhipu">智谱 GLM</option>
                                                <option value="qwen">通义千问</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 下半部：强力人工校对区 */}
                            {tempSubTasks.length > 0 && (
                                <div className="flex-1 flex flex-col min-h-0 bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
                                    <div className="p-2 md:p-3 bg-white border-b border-slate-200 flex justify-between items-center shrink-0">
                                        <h4 className="text-sm font-bold text-slate-800 flex items-center flex-wrap gap-2">
                                            <span>👀 人工校对区 ({tempSubTasks.length} 张图)</span>
                                            <span className="text-[10px] md:text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">请核对 AI 结果</span>
                                        </h4>
                                        <button onClick={() => setTempSubTasks([])} disabled={isCreatingOrder} className="text-xs font-bold text-red-500 hover:text-red-600 bg-red-50 px-2 py-1 rounded shrink-0 disabled:opacity-50">清空</button>
                                    </div>

                                    <div className="flex-1 overflow-y-auto p-2 md:p-4 space-y-3 md:space-y-4 scrollbar-thin">
                                        {tempSubTasks.map((task) => (
                                            <div key={task.id} className={`bg-white border rounded-xl shadow-sm flex flex-col md:flex-row overflow-hidden ${task.error ? 'border-red-300' : 'border-slate-200'}`}>
                                                
                                                <div className="w-full md:w-1/3 bg-slate-100 border-b md:border-b-0 md:border-r border-slate-200 p-2 flex flex-col">
                                                    <div className="flex justify-between items-center mb-2 px-1">
                                                        <span className="text-xs font-bold text-slate-600 truncate mr-2" title={task.name}>{task.name}</span>
                                                        <button onClick={() => handleRemoveTask(task.id)} disabled={isCreatingOrder} className="text-slate-400 hover:text-red-500 p-1 bg-white rounded shadow-sm shrink-0 disabled:opacity-50"><Trash2 className="w-3.5 h-3.5"/></button>
                                                    </div>
                                                    <div className="flex-1 min-h-[120px] md:min-h-[150px] relative bg-white rounded border border-slate-200 flex items-center justify-center p-1">
                                                        {task.image ? <img src={task.image} className="max-w-full max-h-[150px] md:max-h-[250px] object-contain mix-blend-multiply" alt="原图"/> : <span className="text-slate-400 text-xs">无图纸</span>}
                                                    </div>
                                                </div>

                                                <div className="w-full md:w-2/3 p-2 md:p-4 flex flex-col max-h-[250px] md:max-h-[300px] bg-slate-50/50">
                                                    {task.error && <div className="text-xs text-red-500 font-bold mb-2">⚠️ AI 解析失败，请手动看左图添加色号</div>}
                                                    
                                                    <div className="flex-1 overflow-y-auto space-y-1.5 md:space-y-2 pr-1 md:pr-2 scrollbar-thin">
                                                        {task.items.length === 0 && !task.error && (
                                                            <div className="text-center text-slate-400 py-4 text-sm">未识别出色号，请手动添加</div>
                                                        )}
                                                        {task.items.map((item, idx) => {
                                                            const color = MARD_PALETTE.find(c => c.id === item.id);
                                                            return (
                                                                <div key={idx} className="flex items-center gap-1.5 md:gap-2 bg-white p-1.5 md:p-2 rounded-lg border border-slate-200 shadow-sm w-full">
                                                                    <div className="w-5 h-5 md:w-6 md:h-6 rounded shadow-sm border border-slate-200 shrink-0" style={{backgroundColor: color ? `rgb(${color.rgb.join(',')})` : '#eee'}} />
                                                                    
                                                                    <input 
                                                                        type="text" placeholder="色号" value={item.id} disabled={isCreatingOrder}
                                                                        onChange={(e) => handleUpdateTaskItem(task.id, idx, 'id', e.target.value)} 
                                                                        className="w-12 md:w-16 min-w-0 bg-slate-50 border border-slate-200 rounded px-1.5 md:px-2 py-1 text-xs md:text-sm font-bold uppercase focus:ring-1 focus:ring-indigo-400 outline-none disabled:opacity-60" 
                                                                    />
                                                                    
                                                                    <input 
                                                                        type="number" placeholder="数量" value={item.count || ''} disabled={isCreatingOrder}
                                                                        onChange={(e) => handleUpdateTaskItem(task.id, idx, 'count', e.target.value)} 
                                                                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded px-1 md:px-2 py-1 text-xs md:text-sm font-medium focus:ring-1 focus:ring-indigo-400 outline-none text-center disabled:opacity-60" 
                                                                    />
                                                                    
                                                                    <span className="text-[10px] md:text-xs text-slate-400 shrink-0 whitespace-nowrap">颗</span>
                                                                    
                                                                    <button onClick={() => handleRemoveTaskItem(task.id, idx)} disabled={isCreatingOrder} className="p-1 md:p-1.5 text-slate-400 hover:text-red-500 bg-slate-50 hover:bg-red-50 rounded shrink-0 ml-auto transition-colors disabled:opacity-50">
                                                                        <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                                                                    </button>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                    
                                                    <button onClick={() => handleAddTaskItem(task.id)} disabled={isCreatingOrder} className="mt-2 md:mt-3 w-full py-1.5 md:py-2 border-2 border-dashed border-indigo-200 text-indigo-500 hover:bg-indigo-50 rounded-lg text-xs md:text-sm font-bold flex justify-center items-center transition-colors shrink-0 disabled:opacity-50 disabled:bg-slate-50">
                                                        <Plus className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1" /> 添加色号
                                                    </button>
                                                </div>

                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-4 md:p-5 border-t border-slate-100 bg-white flex justify-end gap-3 shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                            <button onClick={() => setIsCreateModalOpen(false)} disabled={isCreatingOrder} className="px-4 md:px-5 py-2 md:py-2.5 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 text-sm font-bold transition-colors disabled:opacity-50">放弃</button>
                            {/* 🚀 防重复提交：通过 disabled 和内部的 loading 状态联动 UI */}
                            <button 
                                onClick={handleConfirmCreate} 
                                disabled={tempSubTasks.length === 0 || !!analyzeProgress || isCreatingOrder} 
                                className="min-w-[120px] px-5 md:px-8 py-2 md:py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50 disabled:from-indigo-400 disabled:to-violet-400 transition-all shadow-lg shadow-indigo-200 text-sm md:text-base flex items-center justify-center"
                            >
                                {isCreatingOrder ? (
                                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> 创建中...</>
                                ) : (
                                    '校对无误，确认建单'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 订单详情组件 */}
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