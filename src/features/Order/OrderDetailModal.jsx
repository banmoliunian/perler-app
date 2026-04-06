import React from 'react';
import { X, CheckCircle2, AlertCircle, Trash2, Package } from 'lucide-react';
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
    showToast
}) => {
    if (!order) return null;

    // 核算目前【还未拼完】的所有图纸所需豆子，并追踪来源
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

    // 转换成数组，展示【所有】色号，缺货的排在最前面
    const needList = Object.entries(remainingNeeds).map(([id, data]) => {
        const currentStock = inventory[id] || 0;
        return {
            id,
            needed: data.total,
            stock: currentStock,
            diff: currentStock - data.total,
            sources: data.sources
        };
    }).sort((a, b) => a.diff - b.diff); 

    const isMissingStock = needList.some(item => item.diff < 0);

    const handleCompleteTask = (task) => {
        if (task.items.length === 0) {
            return markTaskCompleted(task.id); 
        }

        setDialog({
            message: `确认拼完了【${task.name}】吗？\n系统将自动从库存中扣除该图所需的 ${task.items.reduce((sum, i) => sum + i.count, 0)} 颗豆子。`,
            onConfirm: async () => {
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
                markTaskCompleted(task.id);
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

    return (
        <div className="fixed inset-0 z-[1000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 animate-in fade-in duration-200">
            {/* 🚀 修复手机端高度问题：调整 max-h */}
            <div className="bg-white w-full max-w-5xl max-h-[90vh] md:max-h-[95vh] rounded-2xl overflow-hidden shadow-2xl flex flex-col">
                
                {/* 🚀 修复1 (电脑端被遮挡)：顶栏加入 min-w-0 和 truncate 限制文本宽度，防止挤走按钮 */}
                <div className="p-4 md:p-5 border-b border-slate-100 flex justify-between items-start md:items-center bg-slate-50 shrink-0 gap-3">
                    <div className="flex-1 min-w-0">
                        <h3 className="text-lg md:text-xl font-black text-slate-800 flex items-center flex-wrap gap-2">
                            <Package className="w-5 h-5 text-indigo-500 shrink-0" />
                            <span className="truncate" title={order.customer_name}>{order.customer_name}</span>
                            {order.status === 'completed' && <span className="px-2.5 py-1 bg-green-100 text-green-700 text-[10px] md:text-xs rounded-full font-bold shrink-0">已完结</span>}
                            {order.status === 'pending' && <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-[10px] md:text-xs rounded-full font-bold shrink-0">进行中</span>}
                        </h3>
                        <p className="text-xs text-slate-400 mt-1.5 truncate">创建时间: {new Date(order.created_at).toLocaleString()}</p>
                    </div>
                    {/* shrink-0 确保按钮区绝对不会被压缩 */}
                    <div className="flex gap-1 md:gap-2 shrink-0">
                        <button onClick={handleDelete} className="p-1.5 md:p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors" title="删除订单"><Trash2 className="w-5 h-5" /></button>
                        <button onClick={onClose} className="p-1.5 md:p-2 text-slate-400 hover:bg-slate-200 rounded-xl transition-colors"><X className="w-6 h-6" /></button>
                    </div>
                </div>

                {/* 🚀 修复2 (手机端无法下滑)：外层包裹改为 overflow-y-auto lg:overflow-hidden */}
                <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto lg:overflow-hidden min-h-0">
                    
                    {/* 左侧：剩余料单盘点 */}
                    {/* 调整高度限制：手机端根据内容伸展 (h-max)，电脑端限制高度独立滚动 (lg:min-h-0) */}
                    <div className="w-full lg:w-[40%] border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0 lg:shrink lg:min-h-0 bg-white">
                        <div className="p-4 bg-indigo-50/50 border-b border-slate-100 shrink-0">
                            <h4 className="font-bold text-slate-800 flex items-center">
                                📊 剩余用料盘点表
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">仅统计未完成图纸的需求，实时比对当前库存</p>
                        </div>

                        {/* 内容区：手机端直接展示完整内容 (overflow-visible)，电脑端内部滚动 (lg:overflow-y-auto) */}
                        <div className="flex-1 overflow-visible lg:overflow-y-auto p-4 scrollbar-thin">
                            {order.status === 'completed' ? (
                                <div className="h-40 lg:h-full flex flex-col items-center justify-center text-slate-400">
                                    <CheckCircle2 className="w-12 h-12 mb-2 text-green-400" />
                                    <p>订单已全部完结，无需备料</p>
                                </div>
                            ) : needList.length === 0 ? (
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
                    </div>

                    {/* 右侧：子任务图纸进度 */}
                    <div className="w-full lg:w-[60%] flex flex-col bg-slate-50 shrink-0 lg:shrink lg:min-h-0">
                        <div className="p-4 border-b border-slate-200 shrink-0 flex justify-between items-center bg-white">
                            <h4 className="font-bold text-slate-800">📸 生产进度 ({order.sub_tasks.filter(t=>t.is_completed).length}/{order.sub_tasks.length})</h4>
                        </div>
                        
                        <div className="flex-1 overflow-visible lg:overflow-y-auto p-4 md:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 scrollbar-thin">
                            {order.sub_tasks.map((task, idx) => (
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
                                                    className="w-full py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-lg text-sm font-bold transition-colors border border-indigo-100"
                                                >
                                                    一键扣除原料
                                                </button>
                                            ) : (
                                                <button disabled className="w-full py-2 bg-slate-100 text-slate-400 rounded-lg text-sm font-bold cursor-not-allowed">
                                                    已完成
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
};

export default OrderDetailModal;