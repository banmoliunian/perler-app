import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Trash2, Package, Loader2, CalendarClock, MessageSquareText } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const OrderDetailModal = ({ 
    order, 
    onClose, 
    inventory, 
    syncInventoryData, 
    logInventoryAction, 
    updateOrderTasks,
    deleteOrder,
    setDialog,
    showToast,
    updateOrderRevenue
}) => {
    const [processingTasks, setProcessingTasks] = useState(new Set());
    const [revenueInput, setRevenueInput] = useState(order?.revenue || '');
    const [isSavingRevenue, setIsSavingRevenue] = useState(false);

    if (!order) return null;

    const remainingNeeds = {};
    order.sub_tasks.forEach((task, idx) => {
        if (!task.is_completed) {
            task.items.forEach(item => {
                if (!remainingNeeds[item.id]) {
                    remainingNeeds[item.id] = { total: 0, sources: [] };
                }
                remainingNeeds[item.id].total += item.count;
                remainingNeeds[item.id].sources.push({ taskIdx: idx + 1, count: item.count });
            });
        }
    });

    const needList = Object.entries(remainingNeeds).map(([id, data]) => {
        const currentStock = inventory[id] || 0;
        return { id, needed: data.total, stock: currentStock, diff: currentStock - data.total, sources: data.sources };
    }).sort((a, b) => a.diff - b.diff); 

    const isMissingStock = needList.some(item => item.diff < 0);

    const handleCompleteTask = (task) => {
        if (processingTasks.has(task.id)) return;

        if (task.items.length === 0) {
            return markTaskCompleted(task.id); 
        }

        const insufficientColors = [];
        task.items.forEach(item => {
            const currentStock = inventory[item.id] || 0;
            if (currentStock < item.count) {
                insufficientColors.push(`色号 ${item.id} (缺 ${item.count - currentStock} 颗)`);
            }
        });

        if (insufficientColors.length > 0) {
            setDialog({
                message: `⚠️ 库存不足，无法完成扣减！\n\n缺少以下原料：\n${insufficientColors.join('\n')}\n\n请先去“库存大厅”补充存货后再执行此操作。`,
                customButtons: [
                    {
                        text: '我知道了',
                        className: 'px-5 py-2.5 rounded-xl bg-indigo-600 text-white font-bold hover:bg-indigo-700 transition-colors',
                        onClick: () => setDialog(null) 
                    }
                ]
            });
            return;
        }

        setDialog({
            message: `确认拼完了【${task.name}】吗？\n系统将自动从库存中扣除该图所需的 ${task.items.reduce((sum, i) => sum + i.count, 0)} 颗豆子。`,
            onConfirm: async () => {
                setProcessingTasks(prev => new Set(prev).add(task.id));

                try {
                    const newInventory = { ...inventory };
                    const changes = {};
                    let totalDeducted = 0;

                    task.items.forEach(item => {
                        const currentStock = newInventory[item.id] || 0;
                        newInventory[item.id] = Math.max(0, currentStock - item.count); 
                        changes[item.id] = -item.count;
                        totalDeducted += item.count;
                    });

                    await syncInventoryData(newInventory);
                    
                    logInventoryAction(
                        '接单扣件', 
                        `【订单:${order.customer_name}】完成子项【${task.name}】，共消耗 ${totalDeducted} 颗`, 
                        changes
                    );

                    showToast(`🎉 成功扣减 ${totalDeducted} 颗豆子！`);
                    setDialog(null);
                    
                    await markTaskCompleted(task.id);
                } finally {
                    setProcessingTasks(prev => {
                        const newSet = new Set(prev);
                        newSet.delete(task.id);
                        return newSet;
                    });
                }
            }
        });
    };

    const markTaskCompleted = async (taskId) => {
        const newTasks = order.sub_tasks.map(t => t.id === taskId ? { ...t, is_completed: true } : t);
        const isAllDone = newTasks.every(t => t.is_completed);
        await updateOrderTasks(order.id, newTasks, isAllDone ? 'completed' : 'pending');
        if (isAllDone) showToast("🏆 恭喜！该订单下的所有图纸均已拼完！");
    };

    const handleDelete = () => {
        setDialog({
            message: "确定要删除这条订单记录吗？删除后不可恢复。\n(已扣减的库存不会受到影响)",
            onConfirm: async () => {
                await deleteOrder(order.id);
                setDialog(null);
                onClose();
            }
        });
    }

    const handleSaveRevenue = async () => {
        setIsSavingRevenue(true);
        await updateOrderRevenue(order.id, revenueInput);
        setIsSavingRevenue(false);
    };

    return (
        <div className="fixed inset-0 z-[1000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-5xl max-h-[90vh] md:max-h-[95vh] rounded-2xl overflow-hidden shadow-2xl flex flex-col">
                
                <div className="p-4 md:p-5 border-b border-slate-100 flex justify-between items-start bg-slate-50 shrink-0 gap-3">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg md:text-xl font-black text-slate-800 flex items-center flex-wrap gap-2">
                                <Package className="w-5 h-5 text-indigo-500 shrink-0" />
                                <span className="truncate" title={order.customer_name}>{order.customer_name}</span>
                                {order.status === 'completed' && <span className="px-2.5 py-1 bg-green-100 text-green-700 text-[10px] md:text-xs rounded-full font-bold shrink-0">已完结</span>}
                                {order.status === 'pending' && <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-[10px] md:text-xs rounded-full font-bold shrink-0">进行中</span>}
                            </h3>
                            <div className="flex gap-1 md:gap-2 shrink-0 md:hidden">
                                <button onClick={handleDelete} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"><Trash2 className="w-5 h-5" /></button>
                                <button onClick={onClose} className="p-1.5 text-slate-400 hover:bg-slate-200 rounded-xl transition-colors"><X className="w-6 h-6" /></button>
                            </div>
                        </div>

                        {/* 🚀 新增：头部详情信息平铺展示区 */}
                        <div className="flex flex-col md:flex-row gap-2 md:gap-4 mt-2.5">
                            <span className="text-xs text-slate-400">📅 创建于: {new Date(order.created_at).toLocaleString()}</span>
                            {order.estimated_shipping_time && (
                                <span className="text-xs font-bold text-amber-600 flex items-center">
                                    <CalendarClock className="w-3.5 h-3.5 mr-1" /> 预计发货: {order.estimated_shipping_time}
                                </span>
                            )}
                        </div>
                        {order.remarks && (
                            <div className="mt-2.5 text-xs text-slate-600 bg-white p-2 rounded-lg border border-slate-200 flex items-start">
                                <MessageSquareText className="w-4 h-4 mr-1.5 text-indigo-400 shrink-0 mt-px" />
                                <span><strong className="text-slate-700">备注：</strong>{order.remarks}</span>
                            </div>
                        )}
                    </div>
                    
                    <div className="hidden md:flex gap-1 md:gap-2 shrink-0">
                        <button onClick={handleDelete} className="p-1.5 md:p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors" title="删除订单"><Trash2 className="w-5 h-5" /></button>
                        <button onClick={onClose} className="p-1.5 md:p-2 text-slate-400 hover:bg-slate-200 rounded-xl transition-colors"><X className="w-6 h-6" /></button>
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto lg:overflow-hidden min-h-0">
                    
                    <div className="w-full lg:w-[40%] border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0 lg:shrink lg:min-h-0 bg-white">
                        {order.status === 'completed' ? (
                            <div className="h-full flex flex-col items-center justify-center p-4 md:p-6 bg-emerald-50/40">
                                <div className="bg-white p-5 md:p-8 rounded-2xl shadow-sm border border-emerald-100 flex flex-col items-center text-center w-full max-w-sm">
                                    <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mb-4">
                                        <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                                    </div>
                                    <h3 className="text-xl font-black text-slate-800 mb-1">订单已完结</h3>
                                    <p className="text-sm text-slate-500 mb-6">所有图纸均已拼完并扣件</p>

                                    <div className="w-full bg-slate-50 p-4 md:p-5 rounded-2xl border border-slate-100">
                                        <label className="text-xs font-bold text-slate-500 block mb-2.5 text-left">本单总收益 (元)</label>
                                        <div className="flex flex-col sm:flex-row gap-2">
                                            <div className="relative flex-1">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-black">¥</span>
                                                <input
                                                    type="number"
                                                    value={revenueInput}
                                                    onChange={e => setRevenueInput(e.target.value)}
                                                    className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 font-black text-emerald-700 outline-none transition-shadow text-base"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                            <button
                                                onClick={handleSaveRevenue}
                                                disabled={isSavingRevenue || Number(revenueInput) === (order.revenue || 0)}
                                                className="bg-emerald-500 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-emerald-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center text-sm shrink-0 shadow-sm"
                                            >
                                                {isSavingRevenue ? <Loader2 className="w-4 h-4 animate-spin"/> : '保存记录'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="p-4 bg-indigo-50/50 border-b border-slate-100 shrink-0">
                                    <h4 className="font-bold text-slate-800 flex items-center">
                                        📊 剩余用料盘点表
                                    </h4>
                                    <p className="text-xs text-slate-500 mt-1">仅统计未完成图纸的需求，实时比对当前库存</p>
                                </div>

                                <div className="flex-1 overflow-visible lg:overflow-y-auto p-4 scrollbar-thin">
                                    {needList.length === 0 ? (
                                        <div className="text-center text-slate-400 py-8">没有提取到需要颜色的数据</div>
                                    ) : (
                                        <div className="space-y-2">
                                            {isMissingStock && (
                                                <div className="bg-red-50 text-red-700 p-3 rounded-xl text-sm font-medium flex items-start mb-4 border border-red-100">
                                                    <AlertCircle className="w-4 h-4 mr-2 mt-0.5 shrink-0" />
                                                    注意：红色高亮的色号库存不足以完成剩余订单，请及时补货！
                                                </div>
                                            )}

                                            <div className="grid grid-cols-4 gap-2 text-xs font-bold text-slate-500 mb-2 px-2">
                                                <div className="col-span-1">色号</div>
                                                <div className="text-center">需使用</div>
                                                <div className="text-center">当前库存</div>
                                                <div className="text-right">差值</div>
                                            </div>
                                            
                                            {needList.map(item => {
                                                const color = MARD_PALETTE.find(c => c.id === item.id);
                                                const isShort = item.diff < 0; 
                                                return (
                                                    <div key={item.id} className={`flex flex-col p-2 rounded-xl border transition-colors ${isShort ? 'bg-red-50/40 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                                                        <div className="grid grid-cols-4 gap-2 items-center">
                                                            <div className="col-span-1 flex items-center gap-2 font-bold text-sm">
                                                                <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0" style={{backgroundColor: color ? `rgb(${color.rgb.join(',')})` : '#eee'}} />
                                                                <span className={isShort ? 'text-red-700' : 'text-slate-700'}>{item.id}</span>
                                                            </div>
                                                            <div className="text-center font-bold text-slate-700 text-sm">{item.needed}</div>
                                                            <div className="text-center font-bold text-slate-500 text-sm">{item.stock}</div>
                                                            <div className={`text-right font-black text-sm ${isShort ? 'text-red-600' : 'text-green-600'}`}>
                                                                {isShort ? item.diff : `+${item.diff}`}
                                                            </div>
                                                        </div>

                                                        {isShort && (
                                                            <div className="mt-2 pt-2 border-t border-red-100 flex flex-wrap items-center gap-1.5">
                                                                <span className="text-[10px] text-red-400 font-bold mr-1">缺货分布:</span>
                                                                {item.sources.map((src, i) => (
                                                                    <span key={i} className="text-[10px] font-medium bg-white text-red-600 px-1.5 py-0.5 rounded border border-red-100 shadow-sm">
                                                                        图 {src.taskIdx} <span className="opacity-70">({src.count}颗)</span>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    <div className="w-full lg:w-[60%] flex flex-col bg-slate-50 shrink-0 lg:shrink lg:min-h-0">
                        <div className="p-4 border-b border-slate-200 shrink-0 flex justify-between items-center bg-white">
                            <h4 className="font-bold text-slate-800">📸 生产进度 ({order.sub_tasks.filter(t=>t.is_completed).length}/{order.sub_tasks.length})</h4>
                        </div>
                        
                        <div className="flex-1 overflow-visible lg:overflow-y-auto p-4 md:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 scrollbar-thin">
                            {order.sub_tasks.map((task, idx) => {
                                const isProcessing = processingTasks.has(task.id);

                                return (
                                    <div key={task.id} className={`bg-white rounded-xl overflow-hidden border shadow-sm transition-all flex flex-col ${task.is_completed ? 'border-green-200 ring-1 ring-green-100 opacity-80' : 'border-slate-200 hover:shadow-md'}`}>
                                        <div className="h-32 bg-slate-100 border-b border-slate-100 relative group flex items-center justify-center p-2 shrink-0">
                                            <div className="absolute top-2 left-2 bg-black/60 text-white text-xs font-black px-2 py-0.5 rounded shadow-sm z-10 backdrop-blur-sm">
                                                图 {idx + 1}
                                            </div>
                                            {task.image ? (
                                                <img src={task.image} className="max-w-full max-h-full object-contain" alt="图纸" />
                                            ) : (
                                                <span className="text-slate-400 text-sm">无图纸图片</span>
                                            )}
                                            {task.is_completed && (
                                                <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center z-20">
                                                    <CheckCircle2 className="w-12 h-12 text-green-500 drop-shadow-sm" />
                                                </div>
                                            )}
                                        </div>
                                        
                                        <div className="p-3 flex flex-col flex-1">
                                            <div className="font-bold text-sm text-slate-800 line-clamp-2 mb-1 leading-snug" title={task.name}>{task.name}</div>
                                            <div className="text-xs text-slate-500 mb-3 truncate">
                                                需 {task.items.length} 种颜色，共 {task.items.reduce((s, i) => s + i.count, 0)} 颗
                                            </div>
                                            
                                            <div className="mt-auto pt-2">
                                                {!task.is_completed ? (
                                                    <button 
                                                        onClick={() => handleCompleteTask(task)}
                                                        disabled={isProcessing}
                                                        className="w-full py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-lg text-sm font-bold transition-colors border border-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                                                    >
                                                        {isProcessing ? (
                                                            <><Loader2 className="w-4 h-4 mr-2 animate-spin"/> 扣减中...</>
                                                        ) : (
                                                            '一键扣除原料'
                                                        )}
                                                    </button>
                                                ) : (
                                                    <button disabled className="w-full py-2 bg-slate-100 text-slate-400 rounded-lg text-sm font-bold cursor-not-allowed">
                                                        已完成
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default OrderDetailModal;