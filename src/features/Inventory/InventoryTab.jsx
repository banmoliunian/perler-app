import React, { useState, useEffect } from 'react';
import { Package, History, ScanSearch, PlusCircle, Settings, AlertCircle, Palette } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';
import InventoryLogsModal from './InventoryLogsModal';
import SmartDeductModal from './SmartDeductModal';

const InventoryTab = ({
    inventory,
    inventoryLogs,
    syncInventoryData,
    logInventoryAction,
    showToast,
    setDialog,
    openColorPicker 
}) => {
    const [isLogModalOpen, setIsLogModalOpen] = useState(false);
    const [smartDeductData, setSmartDeductData] = useState(null); 
    const [aiProvider, setAiProvider] = useState(() => localStorage.getItem('perler-ai-provider') || 'zhipu');
    
    const [lowStockThreshold, setLowStockThreshold] = useState(() => { const saved = localStorage.getItem('perler-low-stock-threshold'); return saved ? Number(saved) : 200; });
    const [batchStockInput, setBatchStockInput] = useState(1000);
    const [replenishId, setReplenishId] = useState('');
    const [replenishAmount, setReplenishAmount] = useState(500);
    const [correctId, setCorrectId] = useState('');
    const [correctAmount, setCorrectAmount] = useState(0);

    useEffect(() => { localStorage.setItem('perler-ai-provider', aiProvider); }, [aiProvider]);
    useEffect(() => { localStorage.setItem('perler-low-stock-threshold', lowStockThreshold); }, [lowStockThreshold]);

    const handleSmartDeductUpload = (e) => {
        const file = e.target.files[0]; 
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => { 
            const dataUrl = event.target.result; 
            const base64Raw = dataUrl.split(',')[1];
            setSmartDeductData({ imageSrc: dataUrl, mimeType: file.type, base64Raw });
        };
        reader.readAsDataURL(file); 
        e.target.value = null; 
    };

    const handleReplenish = () => {
        const ids = replenishId.split(/[,，\s]+/).filter(Boolean);
        if (ids.length === 0) return showToast("⚠️ 请输入需要操作的色号！");
        const invalidIds = ids.filter(id => !MARD_PALETTE.some(c => c.id === id));
        if (invalidIds.length > 0) return showToast(`⚠️ 找不到色号: ${invalidIds.join(', ')}`);
        if (replenishAmount <= 0) return showToast("⚠️ 补充的数量必须大于 0");
        
        setDialog({
            message: `📦 确定要为色号 ${ids.join(', ')} \n各补充 ${replenishAmount} 颗吗？`,
            onConfirm: () => {
                const newInventory = { ...inventory }; 
                const changes = {};
                ids.forEach(id => { 
                    const currentStock = newInventory[id] || 0; 
                    newInventory[id] = currentStock + replenishAmount; 
                    changes[id] = replenishAmount; 
                });
                
                syncInventoryData(newInventory);
                logInventoryAction('快速补货', `为色号 ${ids.join(', ')} 各补充了 ${replenishAmount} 颗`, changes);
                showToast(`✅ 成功为 ${ids.join(', ')} 各补充了 ${replenishAmount} 颗！`); 
                setReplenishId('');
                setDialog(null);
            }
        });
    };

    const handleSetSpecificStock = () => {
        const ids = correctId.split(/[,，\s]+/).filter(Boolean);
        if (ids.length === 0) return showToast("⚠️ 请输入需要校正的色号！");
        const invalidIds = ids.filter(id => !MARD_PALETTE.some(c => c.id === id));
        if (invalidIds.length > 0) return showToast(`⚠️ 找不到色号: ${invalidIds.join(', ')}`);
        if (correctAmount < 0) return showToast("⚠️ 校正的数量不能小于 0");
        
        setDialog({
            message: `⚠️ 确定要将色号 ${ids.join(', ')} \n强制校正为 ${correctAmount} 颗吗？\n（此操作将覆盖当前该色号的剩余库存）`,
            onConfirm: () => {
                const newInventory = { ...inventory }; 
                const changes = {};
                ids.forEach(id => { 
                    const currentStock = newInventory[id] || 0; 
                    newInventory[id] = correctAmount; 
                    if (correctAmount !== currentStock) changes[id] = correctAmount - currentStock; 
                });
                
                syncInventoryData(newInventory); 
                logInventoryAction('数量校正', `将色号 ${ids.join(', ')} 的库存校正为 ${correctAmount} 颗`, changes);
                showToast(`✅ 成功将 ${ids.join(', ')} 校正为 ${correctAmount} 颗！`); 
                setCorrectId('');
                setDialog(null);
            }
        });
    };

    const handleBatchSetInventory = () => {
        setDialog({
            message: `⚠️ 确定要将所有颜色的豆子数量全部初始化为 ${batchStockInput} 颗吗？\n（这会覆盖当前的所有库存记录，通常只在第一次导入库存时使用）`,
            onConfirm: () => {
                const newInventory = {}; 
                MARD_PALETTE.forEach(color => { newInventory[color.id] = batchStockInput; });
                syncInventoryData(newInventory); 
                logInventoryAction('全初始化', `将所有色号的数量统一设置为 ${batchStockInput} 颗`, null);
                showToast(`✅ 已将全部色号设置为 ${batchStockInput} 颗`); 
                setDialog(null);
            }
        });
    };

    const lowStockColors = MARD_PALETTE.filter(c => (inventory[c.id] || 0) < lowStockThreshold);

    return (
        <div className="space-y-6 md:space-y-8 animate-in fade-in duration-300">
            <div className="bg-white p-4 md:p-6 rounded-xl md:rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden space-y-4">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-400 via-emerald-400 to-amber-400"></div>
                
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                   <div>
                       <h2 className="text-lg md:text-xl font-bold text-slate-900 flex items-center">
                         <Package className="w-5 h-5 md:w-6 md:h-6 mr-2 text-indigo-500" /> 库存大厅
                       </h2>
                       <p className="text-xs md:text-sm text-slate-500 mt-1">时刻掌握豆子剩余数量，红色代表缺货需要补货</p>
                   </div>
                   <button 
                       onClick={() => setIsLogModalOpen(true)}
                       className="flex items-center justify-center text-sm font-bold text-slate-700 bg-slate-100 px-4 py-2 md:py-2.5 rounded-xl border border-slate-200 hover:bg-slate-200 hover:shadow-sm transition-all"
                   >
                       <History className="w-4 h-4 mr-1.5" /> 库存操作记录
                   </button>
                </div>
              
                <div className="flex flex-col gap-3 md:gap-4 pt-2">
                    {/* 🚀 修复点：移除了 flex-none，统一使用 flex-1 等比撑满整行 */}
                    <div className="flex flex-col md:flex-row gap-3">
                        
                        {/* 模块 1: 智能扣减 */}
                        <label className="flex-1 flex justify-center items-center gap-2 bg-gradient-to-r from-indigo-50 to-violet-50 p-2.5 rounded-xl border border-indigo-200 shadow-sm cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all">
                           <ScanSearch className="w-4 h-4 md:w-5 md:h-5 text-indigo-600" />
                           <span className="text-xs md:text-sm font-bold text-indigo-800">上传图纸智能扣减</span>
                           <input type="file" className="hidden" accept="image/*" onChange={handleSmartDeductUpload} />
                        </label>

                        {/* 模块 2: 缺货预警线 */}
                        <div className="flex-1 flex items-center justify-between md:justify-center gap-2 bg-amber-50 p-2.5 rounded-xl border border-amber-200 shadow-sm">
                           <span className="text-xs md:text-sm font-bold text-amber-800 shrink-0">缺货预警线:</span>
                           <div className="flex items-center gap-1">
                               <input type="number" value={lowStockThreshold} onChange={e=>setLowStockThreshold(Number(e.target.value))} className="w-16 md:w-20 border border-amber-300 px-2 py-1.5 rounded text-xs md:text-sm text-center font-bold focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white" />
                               <span className="text-xs text-amber-600 font-medium">颗</span>
                           </div>
                        </div>

                        {/* 模块 3: 一键初始化 */}
                        <div className="flex-1 flex items-center justify-between md:justify-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 shadow-sm">
                           <span className="text-xs md:text-sm font-bold text-slate-700 shrink-0">全初始化为:</span>
                           <div className="flex items-center gap-2">
                               <input type="number" value={batchStockInput} onChange={e=>setBatchStockInput(Number(e.target.value))} className="w-16 md:w-20 border border-slate-300 px-2 py-1.5 rounded text-xs md:text-sm text-center font-bold focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white" />
                               <button onClick={handleBatchSetInventory} className="bg-indigo-600 text-white px-3 py-1.5 rounded text-xs md:text-sm font-bold hover:bg-indigo-700 transition-colors shadow-sm shrink-0">执行</button>
                           </div>
                        </div>
                    </div>

                    <div className="flex flex-col lg:flex-row gap-3">
                        <div className="flex-1 flex flex-wrap md:flex-nowrap items-center gap-2 bg-emerald-50 p-2.5 rounded-xl border border-emerald-200 shadow-sm min-w-min">
                           <span className="text-xs md:text-sm font-bold text-emerald-800 flex items-center w-full md:w-auto shrink-0 mb-1 md:mb-0"><PlusCircle className="w-4 h-4 mr-1"/> 快速补货:</span>
                           
                           <div className="flex-1 min-w-[120px] md:min-w-[100px] relative flex items-center">
                               <input type="text" placeholder="多色号(如A1 B2)" value={replenishId} onChange={e=>setReplenishId(e.target.value.toUpperCase())} className="w-full border border-emerald-300 px-2 py-1.5 pr-8 text-xs md:text-sm font-bold text-slate-700 uppercase rounded focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-white" />
                               <button 
                                  onClick={() => {
                                      const currentIds = replenishId.split(/[,，\s]+/).filter(Boolean);
                                      openColorPicker && openColorPicker('inventory-multi', (selectedIds) => {
                                          setReplenishId(selectedIds.join(' '));
                                      }, currentIds);
                                  }} 
                                  className="absolute right-1 p-1.5 text-emerald-600 hover:bg-emerald-100 rounded transition-colors" 
                                  title="从色板多选"
                               >
                                   <Palette className="w-3.5 h-3.5" />
                               </button>
                           </div>

                           <span className="text-emerald-600 text-xs font-bold shrink-0">+</span>
                           <input type="number" placeholder="数量" value={replenishAmount} onChange={e=>setReplenishAmount(Number(e.target.value))} className="w-16 md:w-20 border border-emerald-300 px-2 py-1.5 text-xs md:text-sm font-bold text-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-white shrink-0" />
                           <button onClick={handleReplenish} className="w-full md:w-auto bg-emerald-600 text-white px-4 py-1.5 rounded text-xs md:text-sm font-bold hover:bg-emerald-700 transition-colors shadow-sm shrink-0 mt-2 md:mt-0">补充</button>
                        </div>

                        <div className="flex-1 flex flex-wrap md:flex-nowrap items-center gap-2 bg-blue-50 p-2.5 rounded-xl border border-blue-200 shadow-sm min-w-min">
                           <span className="text-xs md:text-sm font-bold text-blue-800 flex items-center w-full md:w-auto shrink-0 mb-1 md:mb-0"><Settings className="w-4 h-4 mr-1"/> 数量校正:</span>
                           
                           <div className="flex-1 min-w-[120px] md:min-w-[100px] relative flex items-center">
                               <input type="text" placeholder="多色号(如A1 B2)" value={correctId} onChange={e=>setCorrectId(e.target.value.toUpperCase())} className="w-full border border-blue-300 px-2 py-1.5 pr-8 text-xs md:text-sm font-bold text-slate-700 uppercase rounded focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white" />
                               <button 
                                  onClick={() => {
                                      const currentIds = correctId.split(/[,，\s]+/).filter(Boolean);
                                      openColorPicker && openColorPicker('inventory-multi', (selectedIds) => {
                                          setCorrectId(selectedIds.join(' '));
                                      }, currentIds);
                                  }} 
                                  className="absolute right-1 p-1.5 text-blue-600 hover:bg-blue-100 rounded transition-colors" 
                                  title="从色板多选"
                               >
                                   <Palette className="w-3.5 h-3.5" />
                               </button>
                           </div>

                           <span className="text-blue-600 text-xs font-bold shrink-0">=</span>
                           <input type="number" placeholder="数量" value={correctAmount} onChange={e=>setCorrectAmount(Number(e.target.value))} className="w-16 md:w-20 border border-blue-300 px-2 py-1.5 text-xs md:text-sm font-bold text-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white shrink-0" />
                           <button onClick={handleSetSpecificStock} className="w-full md:w-auto bg-blue-600 text-white px-4 py-1.5 rounded text-xs md:text-sm font-bold hover:bg-blue-700 transition-colors shadow-sm shrink-0 mt-2 md:mt-0">校正</button>
                        </div>
                    </div>
                </div>
            </div>

            {lowStockColors.length > 0 && (
                <div className="bg-red-50 border border-red-200 p-4 md:p-5 rounded-xl md:rounded-2xl shadow-sm animate-in zoom-in-95 duration-300">
                    <div className="flex items-start gap-2 mb-3 md:mb-4">
                        <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
                        <div className="text-red-800 font-bold text-sm md:text-base leading-snug">
                            目前有 <span className="text-red-600 text-lg mx-1">{lowStockColors.length}</span> 个色号的数量低于预警值 ({lowStockThreshold} 颗)，请记得补货：
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2 md:gap-3 max-h-[200px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-red-200">
                        {lowStockColors.map(c => (
                            <div key={c.id} className="flex items-center gap-1.5 md:gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-red-100 shadow-sm hover:shadow-md hover:border-red-300 transition-all cursor-default group">
                                <span className="w-3.5 h-3.5 md:w-4 md:h-4 rounded-full shadow-inner border border-slate-200/60 shrink-0" style={{backgroundColor: `rgb(${c.rgb.join(',')})`}}></span>
                                <span className="font-bold text-red-600 text-xs md:text-sm group-hover:scale-110 transition-transform">{c.id}</span>
                                <span className="text-red-400 text-[10px] md:text-xs font-medium">剩 {inventory[c.id] || 0}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3 md:gap-4">
               {MARD_PALETTE.map(color => {
                  const stock = inventory[color.id] || 0;
                  const isLow = stock < lowStockThreshold;
                  return (
                     <div key={color.id} className={`flex flex-col p-2.5 md:p-3 rounded-xl border-2 transition-colors ${isLow ? 'border-red-300 bg-red-50/40 shadow-[0_0_10px_rgba(239,68,68,0.1)]' : 'border-transparent bg-white shadow-sm hover:shadow-md'}`}>
                        <div className="flex items-center gap-2 mb-2">
                           <span className="w-5 h-5 md:w-6 md:h-6 rounded-full shadow-inner border border-slate-200/60 shrink-0" style={{backgroundColor: `rgb(${color.rgb.join(',')})`}}></span>
                           <span className={`font-bold text-xs md:text-sm ${isLow ? 'text-red-700' : 'text-slate-800'}`}>{color.id}</span>
                        </div>
                        <div className={`flex items-center justify-between w-full mt-auto bg-slate-50 border rounded-md px-2 py-1 md:py-1.5 ${isLow ? 'border-red-200 bg-red-50/50' : 'border-slate-200'}`}>
                           <span className={`font-bold text-xs md:text-sm truncate mr-1 ${isLow ? 'text-red-600' : 'text-slate-700'}`}>{stock}</span>
                           <span className="text-[10px] md:text-xs text-slate-400 shrink-0">颗</span>
                        </div>
                     </div>
                  )
               })}
            </div>

            <InventoryLogsModal 
                isOpen={isLogModalOpen} 
                onClose={() => setIsLogModalOpen(false)} 
                inventoryLogs={inventoryLogs} 
                inventory={inventory} 
                syncInventoryData={syncInventoryData} 
                logInventoryAction={logInventoryAction} 
                showToast={showToast} 
                setDialog={setDialog} 
            />
            
            <SmartDeductModal 
                initialData={smartDeductData} 
                onClose={() => setSmartDeductData(null)} 
                inventory={inventory} 
                syncInventoryData={syncInventoryData} 
                logInventoryAction={logInventoryAction} 
                showToast={showToast}
                aiProvider={aiProvider}
                setAiProvider={setAiProvider}
                setDialog={setDialog}
            />
        </div>
    );
};

export default InventoryTab;