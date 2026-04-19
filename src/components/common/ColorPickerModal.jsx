import React from 'react';
import { Filter, RefreshCw, Palette, X, Check, Wand2, PackageSearch, CheckCircle2 } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const ColorPickerModal = ({
  config, 
  onClose,
  searchQuery,
  onSearchChange,
  tempSelectedColors,
  colorStats,
  onColorClick,
  onConfirmExclude,
  onConfirmMulti // 🚀 接收新增的回调
}) => {
  if (!config.isOpen) return null;

  const shouldShowUsageHint = config.mode === 'from' || config.mode === 'to' || config.mode === 'exclude';
  
  // 🚀 核心判定：当前是否处于“多选”模式
  const isMultiMode = config.mode === 'exclude' || config.mode === 'inventory-multi';

  return (
    <div className="fixed inset-0 z-[4000] bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95">

        {/* Header */}
        <div className="p-4 md:p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 flex items-center text-sm md:text-base">
            {config.mode === 'exclude' && <><Filter className="w-4 h-4 mr-2 text-indigo-600" />选择要过滤的缺货色号 (可多选)</>}
            {config.mode === 'inventory-multi' && <><PackageSearch className="w-4 h-4 mr-2 text-indigo-600" />批量选择需要操作的色号</>}
            {config.mode === 'from' && <><RefreshCw className="w-4 h-4 mr-2 text-indigo-600" />选择要被替换的【原色号】</>}
            {config.mode === 'to' && <><RefreshCw className="w-4 h-4 mr-2 text-indigo-600" />选择替换后的【新色号】</>}
            {config.mode === 'paint' && <><Palette className="w-4 h-4 mr-2 text-indigo-600" />请选择画笔颜色</>}
          </h3>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-200 transition-colors">
            <X className="w-5 h-5 text-slate-400 hover:text-slate-600" />
          </button>
        </div>

        {/* Search & 提示区域 */}
        <div className="p-3 md:p-4 border-b border-slate-200 shrink-0">
          <input
            type="text"
            placeholder="搜索色号 (如 A1 或 M15)..."
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            className="w-full bg-slate-100 border border-slate-200 px-4 py-2.5 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-indigo-400 outline-none transition-all font-medium text-slate-700 placeholder:text-slate-400 uppercase"
          />
          
          {shouldShowUsageHint && colorStats && colorStats.length > 0 && (
            <div className="mt-4 md:mt-5 flex items-start bg-emerald-50/50 border border-emerald-100 p-2.5 md:p-3 rounded-lg md:rounded-xl">
              <div className="w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-emerald-500 shrink-0 mt-[5px] md:mt-[6px] mr-2"></div>
              <p className="text-[10px] md:text-xs text-slate-600 leading-relaxed text-left m-0">
                带 <span className="text-emerald-600 font-bold mx-0.5">绿点</span> 的表示当前图纸正在使用的色号，优先推荐选择这些颜色，以保持画面色彩统一。
              </p>
            </div>
          )}
        </div>

        {/* Color Grid */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3 md:gap-4 content-start bg-slate-50/50">
          {MARD_PALETTE.filter(c => c.id.toLowerCase().includes(searchQuery.toLowerCase()) || c.name?.toLowerCase().includes(searchQuery.toLowerCase())).map(c => {
            // 🚀 这里改为使用 isMultiMode 判断是否可以多选高亮
            const isSelected = isMultiMode ? tempSelectedColors.includes(c.id) : false;
            const isUsed = shouldShowUsageHint && colorStats?.some(stat => stat.id === c.id);

            return (
              <button
                key={c.id}
                onClick={() => onColorClick(c.id)}
                className={`relative flex flex-col items-center p-2 md:p-3 rounded-xl border-2 transition-all ${isSelected ? 'border-indigo-500 bg-indigo-50 scale-105 shadow-md' : 'border-slate-200 bg-white hover:border-indigo-300 hover:shadow-sm'}`}
              >
                {isUsed && (
                    <span className="absolute top-1 right-1 w-2 md:w-2.5 h-2 md:h-2.5 bg-emerald-400 rounded-full shadow-sm border border-white" title="图纸中已使用"></span>
                )}
                
                {isSelected && <span className="absolute -top-2 -right-2 bg-indigo-500 text-white rounded-full p-0.5 shadow-sm z-10"><Check className="w-3.5 h-3.5" /></span>}
                <span className="w-7 h-7 md:w-8 md:h-8 rounded-full shadow-inner border border-slate-200/60 mb-1.5" style={{ backgroundColor: `rgb(${c.rgb.join(',')})` }}></span>
                <span className={`text-xs font-bold ${isSelected ? 'text-indigo-700' : 'text-slate-700'}`}>{c.id}</span>
              </button>
            )
          })}
        </div>

        {/* Footer (🚀 只要是多选模式，就显示底部栏) */}
        {isMultiMode && (
          <div className="p-4 border-t border-slate-200 bg-white flex justify-between items-center shrink-0 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
            <span className="text-sm text-slate-600 font-medium">
              已选择 <strong className="text-indigo-600 text-base mx-1">{tempSelectedColors.length}</strong> 个色号
            </span>
            <div className="flex gap-2 md:gap-3">
              <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">取消</button>
              
              {/* 区分不同模式下的确认按钮文字和行为 */}
              <button 
                onClick={config.mode === 'exclude' ? onConfirmExclude : onConfirmMulti} 
                className="px-5 md:px-6 py-2.5 text-sm bg-indigo-600 text-white font-bold rounded-xl shadow-md hover:bg-indigo-700 transition-colors flex items-center"
              >
                {config.mode === 'exclude' ? (
                   <><Wand2 className="w-4 h-4 mr-1.5" /> 确认过滤并重新生成</>
                ) : (
                   <><CheckCircle2 className="w-4 h-4 mr-1.5" /> 确认使用这些色号</>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ColorPickerModal;