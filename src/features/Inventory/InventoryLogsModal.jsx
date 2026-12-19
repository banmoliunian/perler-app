import React, { useState } from 'react';
import { History, RefreshCw, Wand2, ScanSearch, PlusCircle, Settings, Undo, X, ChevronUp, ChevronDown, Loader2 } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors'; // 🚀 统一使用全局色卡

const InventoryLogsModal = ({ 
  isOpen, 
  onClose, 
  inventoryLogs,
  hasMoreLogs,    
  loadMoreLogs,   
  inventory, 
  syncInventoryData, 
  logInventoryAction, 
  markLogAsUndone,
  showToast, 
  setDialog 
}) => {
  const [expandedLogIds, setExpandedLogIds] = useState(new Set());
  const [loadingMore, setLoadingMore] = useState(false);
  const [locallyUndoneIds, setLocallyUndoneIds] = useState(new Set()); // 🚀 本地立即缓存已撤销的ID，防止重复点击

  if (!isOpen) return null;

  const toggleLogExpansion = (id) => { 
    const newExpanded = new Set(expandedLogIds); 
    if (newExpanded.has(id)) newExpanded.delete(id); 
    else newExpanded.add(id); 
    setExpandedLogIds(newExpanded); 
  };

  const handleUndoLog = (log) => {
    if (!log.color_changes || Object.keys(log.color_changes).length === 0) return showToast("⚠️ 此操作没有具体的数量变动，无法撤销");
    
    setDialog({
        message: `确定要撤销这条操作吗？\n\n【${log.message}】\n\n系统将自动进行反向数量增减。`,
        onConfirm: () => {
            const newInventory = { ...inventory }; 
            const inverseChanges = {};
            Object.entries(log.color_changes).forEach(([id, amount]) => {
                const currentStock = newInventory[id] || 0; 
                const reverseAmount = -amount; 
                newInventory[id] = Math.max(0, currentStock + reverseAmount); 
                inverseChanges[id] = reverseAmount; // 🚀 修正：记录实际反向变化的数值
            });
            syncInventoryData(newInventory); 
            logInventoryAction('撤销操作', `反向执行了: ${log.action_type}`, inverseChanges);
            
            if (markLogAsUndone) markLogAsUndone(log.id); 
            
            // 🚀 瞬间在 UI 上隐藏撤销按钮，体验更流畅
            setLocallyUndoneIds(prev => new Set(prev).add(log.id)); 
            
            showToast("✅ 已成功撤销该操作并恢复库存！"); 
            setDialog(null);
        }
    });
  };

  const handleLoadMore = async () => {
    setLoadingMore(true);
    if (loadMoreLogs) await loadMoreLogs();
    setLoadingMore(false);
  };

  return (
    <div className="fixed inset-0 z-[500] bg-slate-900/50 flex items-end md:items-center justify-end md:justify-center backdrop-blur-sm animate-in fade-in duration-200">
        <div className="bg-slate-50 w-full md:w-[480px] h-[85vh] md:h-[600px] md:rounded-2xl rounded-t-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-10 md:slide-in-from-bottom-0 md:zoom-in-95 duration-300">
            
            <div className="bg-white px-5 py-4 border-b border-slate-200 flex justify-between items-center shrink-0 relative">
                <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto absolute top-2 left-1/2 -translate-x-1/2 md:hidden"></div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center mt-2 md:mt-0">
                  <History className="w-5 h-5 mr-2 text-indigo-600" /> 库存流转日志
                </h3>
                <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors mt-2 md:mt-0">
                  <X className="w-5 h-5" />
                </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-thin scrollbar-thumb-slate-300 bg-gradient-to-b from-white/50 to-slate-50">
                {inventoryLogs.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400">
                      <History className="w-12 h-12 mb-3 opacity-50" />
                      <p className="text-sm font-medium">暂无库存操作记录</p>
                    </div>
                ) : (
                    <div className="relative border-l-2 border-indigo-200 ml-4 space-y-8 pb-4">
                        {inventoryLogs.map((log) => {
                            const dateObj = new Date(log.created_at); 
                            const isExpanded = expandedLogIds.has(log.id); 
                            const hasDetails = log.color_changes && Object.keys(log.color_changes).length > 0;
                            
                            // 🚀 核心逻辑：判断记录是否可以撤销
                            const isUndone = log.is_undone || locallyUndoneIds.has(log.id);
                            const canUndo = log.action_type !== '撤销操作' && log.action_type !== 'UNDO' && log.action_type !== '全初始化' && hasDetails && !isUndone;

                            let icon = <History className="w-4 h-4 text-slate-500"/>; 
                            let bgClass = "bg-slate-100 border-slate-200"; 
                            
                            if (log.action_type === '全初始化') { icon = <RefreshCw className="w-4 h-4 text-amber-500"/>; bgClass = "bg-amber-50 border-amber-200"; } 
                            else if (log.action_type === '内部扣减') { icon = <Wand2 className="w-4 h-4 text-indigo-500"/>; bgClass = "bg-indigo-50 border-indigo-200"; } 
                            else if (log.action_type === '智能扣减' || log.action_type === '智能扣件') { icon = <ScanSearch className="w-4 h-4 text-indigo-500"/>; bgClass = "bg-indigo-50 border-indigo-200"; } 
                            else if (log.action_type === '快速补货') { icon = <PlusCircle className="w-4 h-4 text-emerald-500"/>; bgClass = "bg-emerald-50 border-emerald-200"; } 
                            else if (log.action_type === '数量校正') { icon = <Settings className="w-4 h-4 text-indigo-500"/>; bgClass = "bg-indigo-50 border-indigo-200"; } 
                            else if (log.action_type === '撤销操作' || log.action_type === 'UNDO') { icon = <Undo className="w-4 h-4 text-rose-500"/>; bgClass = "bg-rose-50 border-rose-200"; }

                            return (
                                <div key={log.id} className="relative pl-6">
                                    <div className={`absolute -left-[17px] top-0 w-8 h-8 rounded-full border-2 flex items-center justify-center shadow-sm ${bgClass}`}>{icon}</div>
                                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                                        <div className="flex justify-between items-start mb-1.5">
                                            <span className="text-[10px] text-slate-400 font-medium flex items-center">
                                              {dateObj.toLocaleDateString()} {dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                              {/* 已撤销的状态标记 */}
                                              {isUndone && <span className="ml-2 bg-slate-100 text-slate-400 border border-slate-200 px-1.5 py-0.5 rounded shadow-sm text-[9px] font-bold">已撤销</span>}
                                            </span>
                                            
                                            {canUndo && (
                                              <button onClick={() => handleUndoLog(log)} className="text-[10px] bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 px-2 py-1 rounded flex items-center transition-colors" title="撤销此操作并恢复库存">
                                                <Undo className="w-3 h-3 mr-1" /> 撤销
                                              </button>
                                            )}
                                        </div>
                                        <p className={`text-sm font-bold leading-snug ${log.action_type === '撤销操作' || log.action_type === 'UNDO' ? 'text-rose-600' : 'text-slate-800'}`}>
                                          {log.message}
                                        </p>
                                        
                                        {hasDetails && (
                                            <div className="mt-3 border-t border-slate-100 pt-2">
                                                <button onClick={() => toggleLogExpansion(log.id)} className="flex items-center text-xs font-medium text-indigo-600 hover:text-indigo-700 transition-colors w-full justify-between">
                                                  色号变动明细{isExpanded ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}
                                                </button>
                                                {isExpanded && (
                                                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 animate-in slide-in-from-top-2 duration-200">
                                                        {Object.entries(log.color_changes).map(([colorId, amount]) => {
                                                            const matchedColor = MARD_PALETTE.find(c => c.id === colorId);
                                                            const isPositive = amount > 0;
                                                            return (
                                                                <div key={colorId} className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2 py-1.5 rounded-lg">
                                                                    <span className="w-3 h-3 rounded-full shadow-inner border border-slate-300 shrink-0" style={{backgroundColor: matchedColor ? `rgb(${matchedColor.rgb.join(',')})` : '#ccc'}}></span>
                                                                    <span className="text-xs font-bold text-slate-700">{colorId}</span>
                                                                    <span className={`text-[10px] font-bold ml-auto ${isPositive ? 'text-emerald-600' : 'text-rose-600'}`}>
                                                                      {isPositive ? `+${amount}` : amount}
                                                                    </span>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}

                        {hasMoreLogs && inventoryLogs.length > 0 && (
                            <div className="relative pl-6 mt-4 pt-2">
                                <button
                                    onClick={handleLoadMore}
                                    disabled={loadingMore}
                                    className="w-full flex items-center justify-center px-5 py-3 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 font-bold text-sm hover:bg-indigo-100 transition-colors disabled:opacity-50 shadow-sm"
                                >
                                    {loadingMore ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ChevronDown className="w-4 h-4 mr-2" />}
                                    {loadingMore ? '正在提取记录...' : '加载更多历史操作'}
                                </button>
                            </div>
                        )}
                        
                        {!hasMoreLogs && inventoryLogs.length > 0 && (
                            <div className="relative pl-6 mt-6 pb-2 text-center text-xs text-slate-400 font-medium">
                                — 已经到底啦 —
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    </div>
  );
};

export default InventoryLogsModal;