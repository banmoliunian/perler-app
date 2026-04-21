import React from 'react';
import { Target, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, CheckCircle2, Play, Palette, XCircle, Focus } from 'lucide-react';

const ControlPanel = ({
    step, setStep, isSelecting, isBoardStep, gridParams,
    colorStats, activeColor, setActiveColor,
    nudgeCrosshair, extractBoardImage, processColors,
    overrideGrid, setOverrideGrid
}) => {
    const getStepTitle = () => {
        if (step === 'board_tl') return '① 定图纸左上角';
        if (step === 'board_br') return '② 定图纸右下角';
        if (step === 'grid_tl') return '③ 选5x5左上角';
        if (step === 'grid_br') return '④ 选5x5右下角';
        return '';
    };

    return (
        <div className="shrink-0 w-full md:w-80 lg:w-96 bg-white flex flex-col border-t md:border-t-0 md:border-l border-slate-200 z-10 shadow-[0_-10px_20px_rgba(0,0,0,0.1)] md:shadow-none max-h-[45vh] md:max-h-none md:h-full transition-all relative">
            
            {/* 头部区域 */}
            <div className="p-2 md:p-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/50 shrink-0">
                {isSelecting ? (
                    <>
                        <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                                <Target className="w-4 h-4 text-violet-600 animate-pulse shrink-0" />
                                <h3 className="font-bold text-slate-800 text-xs md:text-sm whitespace-nowrap truncate">
                                    {getStepTitle()}
                                </h3>
                            </div>
                            <p className="text-[10px] text-slate-500 hidden md:block mt-0.5">{isBoardStep ? '框选有效图纸区域' : '框选 5x5 网格校准规模'}</p>
                        </div>

                        {/* 头部右侧操作按钮组 */}
                        <div className="flex items-center gap-1.5 md:gap-2 shrink-0 ml-2">
                            {step.endsWith('_tl') ? (
                                <button onClick={() => setStep(isBoardStep ? 'board_br' : 'grid_br')} className="px-3 py-1.5 md:py-2 text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg shadow-sm flex items-center transition-all active:scale-95 whitespace-nowrap">
                                    下一步 <ChevronRight className="w-3 h-3 ml-0.5" />
                                </button>
                            ) : (
                                <>
                                    <button onClick={() => setStep(isBoardStep ? 'board_tl' : 'grid_tl')} className="px-2.5 py-1.5 md:py-2 text-xs font-bold text-slate-500 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap">
                                        重选
                                    </button>
                                    <button onClick={isBoardStep ? extractBoardImage : processColors} className="px-3 py-1.5 md:py-2 text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg shadow-sm flex items-center transition-all active:scale-95 whitespace-nowrap">
                                        {isBoardStep ? <CheckCircle2 className="w-3 h-3 mr-1" /> : <Play className="w-3 h-3 mr-1 fill-current" />}
                                        {isBoardStep ? '截取' : '提取'}
                                    </button>
                                </>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                                <Palette className="w-4 h-4 text-violet-600 shrink-0" />
                                <h3 className="font-bold text-slate-800 text-xs md:text-sm truncate">沉浸式拼豆中</h3>
                            </div>
                            <p className="text-[10px] text-slate-500 truncate mt-0.5">网格: {gridParams?.totalCols || 0}x{gridParams?.totalRows || 0} · 共 {colorStats.length} 色</p>
                        </div>
                        <button onClick={() => setStep('upload')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-bold transition-colors flex items-center shrink-0 ml-2">
                            <XCircle className="w-3 h-3 mr-1" /> 退出
                        </button>
                    </>
                )}
            </div>

            {/* 定位模式：内容区 */}
            {isSelecting && (
                // 极限压缩 Padding，改用 flex gap 保证间距统一
                <div className="flex-1 min-h-0 flex flex-col p-2 pb-6 md:p-6 overflow-y-auto overscroll-contain gap-2">
                    
                    {step === 'grid_br' && gridParams && (
                        // 紧凑型修正面板
                        <div className="p-1.5 md:p-3 bg-violet-50 rounded-lg border border-violet-100 shrink-0">
                            <label className="text-[10px] font-bold text-violet-600 mb-1 flex items-center justify-between">
                                <span>📐 修正网格数量</span>
                            </label>
                            <div className="flex items-center gap-1.5">
                                <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-md overflow-hidden focus-within:border-violet-400 focus-within:ring-1 focus-within:ring-violet-400">
                                    <span className="pl-1.5 text-[10px] text-slate-400 font-medium shrink-0">宽</span>
                                    <input type="number" min="1" placeholder={gridParams.totalCols} value={overrideGrid.cols} onChange={(e) => setOverrideGrid(p => ({ ...p, cols: e.target.value }))} className="w-full p-1 text-xs font-bold text-slate-800 bg-transparent border-none focus:outline-none text-center min-w-0" />
                                </div>
                                <span className="text-slate-400 font-bold text-xs shrink-0">×</span>
                                <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-md overflow-hidden focus-within:border-violet-400 focus-within:ring-1 focus-within:ring-violet-400">
                                    <span className="pl-1.5 text-[10px] text-slate-400 font-medium shrink-0">高</span>
                                    <input type="number" min="1" placeholder={gridParams.totalRows} value={overrideGrid.rows} onChange={(e) => setOverrideGrid(p => ({ ...p, rows: e.target.value }))} className="w-full p-1 text-xs font-bold text-slate-800 bg-transparent border-none focus:outline-none text-center min-w-0" />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 紧凑型微调面板 */}
                    <div className="shrink-0 flex flex-col bg-slate-50 p-1.5 md:p-3 rounded-lg border border-slate-100">
                        {/* 🚀 改动：去除了 hidden md:block，把字号改成了极小的 text-[9px]，间距改成 mb-1.5 */}
                        <span className="text-[9px] md:text-[10px] font-bold text-slate-400 mb-1.5 md:mb-3 text-center">像素级微调手柄 (按Shift大步)</span>
                        <div className="flex w-full gap-1 md:gap-1.5 p-1 md:p-1.5 bg-white rounded-lg shadow-sm border border-slate-200">
                            {/* 🚀 按钮高度依然保持压缩，节省纵向空间 */}
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? -0.5 : -0.05)} className="flex-1 py-1.5 md:py-3 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-md transition-colors flex items-center justify-center">
                                <ChevronUp className="w-4 h-4 md:w-5 md:h-5"/>
                            </button>
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? 0.5 : 0.05)} className="flex-1 py-1.5 md:py-3 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-md transition-colors flex items-center justify-center">
                                <ChevronDown className="w-4 h-4 md:w-5 md:h-5"/>
                            </button>
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? -0.5 : -0.05, 0)} className="flex-1 py-1.5 md:py-3 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-md transition-colors flex items-center justify-center">
                                <ChevronLeft className="w-4 h-4 md:w-5 md:h-5"/>
                            </button>
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? 0.5 : 0.05, 0)} className="flex-1 py-1.5 md:py-3 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-md transition-colors flex items-center justify-center">
                                <ChevronRight className="w-4 h-4 md:w-5 md:h-5"/>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 游玩模式：色卡高亮列表 */}
            {step === 'play' && (
                <div className="w-full md:flex-1 min-h-0 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto bg-slate-50/50 p-2 pb-6 md:p-3">
                    <div className="flex flex-row md:flex-col gap-2 md:gap-2 w-max md:w-full">
                        {colorStats.map(color => (
                            <button 
                                key={color.id}
                                onClick={() => setActiveColor(activeColor === color.id ? null : color.id)}
                                className={`shrink-0 w-[140px] md:w-full p-2 md:p-2.5 rounded-xl border flex items-center justify-between transition-all ${activeColor === color.id ? 'bg-violet-50 border-violet-400 shadow-sm ring-1 ring-violet-400' : 'bg-white border-slate-200 hover:border-violet-200 hover:bg-slate-50'}`}
                            >
                                <div className="flex items-center gap-2 md:gap-3 min-w-0">
                                    <div className="w-6 h-6 md:w-8 md:h-8 shrink-0 rounded md:rounded-lg border border-slate-200/50 shadow-sm" style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }} />
                                    <div className="flex flex-col items-start min-w-0">
                                        <span className={`text-xs md:text-sm font-bold ${activeColor === color.id ? 'text-violet-800' : 'text-slate-700'} truncate w-full text-left`}>{color.id}</span>
                                        <span className="text-[10px] text-slate-400 font-medium shrink-0">需 {color.count} 颗</span>
                                    </div>
                                </div>
                                {activeColor === color.id && <Focus className="w-4 h-4 text-violet-500 shrink-0 ml-1 md:mr-0" />}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default ControlPanel;