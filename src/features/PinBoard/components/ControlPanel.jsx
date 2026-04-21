import React from 'react';
import { Target, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, CheckCircle2, Play, Palette, XCircle, Focus } from 'lucide-react';

const ControlPanel = ({
    step, setStep, isSelecting, isBoardStep, gridParams,
    colorStats, activeColor, setActiveColor,
    nudgeCrosshair, extractBoardImage, processColors,
    overrideGrid, setOverrideGrid
}) => {
    return (
        <div className="shrink-0 w-full md:w-80 lg:w-96 bg-white flex flex-col border-t md:border-t-0 md:border-l border-slate-200 z-10 shadow-[0_-10px_20px_rgba(0,0,0,0.1)] md:shadow-none max-h-[45vh] md:max-h-none md:h-full transition-all relative">
            
            {/* 🚀 优化：头部区域重构，加入右侧操作按钮组 */}
            <div className="p-2.5 md:p-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/50 shrink-0">
                {isSelecting ? (
                    <>
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                                <Target className="w-4 h-4 text-violet-600 animate-pulse shrink-0" />
                                <h3 className="font-bold text-slate-800 text-xs md:text-sm whitespace-nowrap">
                                    {step.endsWith('_tl') ? '第一步：定左上角' : '第二步：定右下角'}
                                </h3>
                            </div>
                            <p className="text-[10px] text-slate-500 hidden md:block">{isBoardStep ? '框选有效图纸区域' : '框选 5x5 网格校准规模'}</p>
                        </div>

                        {/* 🚀 核心改动：把下一步/确认按钮移到这里！永远不会被底部 Tab 挡住 */}
                        <div className="flex items-center gap-1.5 md:gap-2">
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
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                                <Palette className="w-4 h-4 text-violet-600 shrink-0" />
                                <h3 className="font-bold text-slate-800 text-xs md:text-sm">沉浸式拼豆中</h3>
                            </div>
                            <p className="text-[10px] text-slate-500">网格: {gridParams?.totalCols || 0}x{gridParams?.totalRows || 0} · 共 {colorStats.length} 色</p>
                        </div>
                        <button onClick={() => setStep('upload')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-bold transition-colors flex items-center shrink-0">
                            <XCircle className="w-3 h-3 mr-1" /> 退出
                        </button>
                    </>
                )}
            </div>

            {/* 定位模式：内容区 (纯净的微调手柄和输入框) */}
            {isSelecting && (
                <div className="flex-1 flex flex-col p-3 md:p-6 overflow-y-auto">
                    <div className="shrink-0 flex flex-col items-center bg-slate-50 p-2.5 md:p-4 rounded-xl border border-slate-100 mb-3 md:mb-4">
                        <span className="text-[10px] font-bold text-slate-400 mb-2 md:mb-3">像素级微调手柄 (按Shift加速)</span>
                        <div className="grid grid-cols-3 gap-1 md:gap-1.5 p-1 md:p-1.5 bg-white rounded-xl shadow-sm border border-slate-200">
                            <div />
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? -0.5 : -0.05)} className="p-2.5 md:p-4 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-lg transition-colors"><ChevronUp className="w-5 h-5"/></button>
                            <div />
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? -0.5 : -0.05, 0)} className="p-2.5 md:p-4 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-lg transition-colors"><ChevronLeft className="w-5 h-5"/></button>
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? 0.5 : 0.05)} className="p-2.5 md:p-4 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-lg transition-colors"><ChevronDown className="w-5 h-5"/></button>
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? 0.5 : 0.05, 0)} className="p-2.5 md:p-4 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded-lg transition-colors"><ChevronRight className="w-5 h-5"/></button>
                        </div>
                    </div>

                    {step === 'grid_br' && gridParams && (
                        <div className="p-2.5 md:p-3 bg-violet-50 rounded-xl border border-violet-100 shrink-0">
                            <label className="text-[10px] font-bold text-violet-600 mb-2 flex items-center justify-between">
                                <span>📐 发现网格没对齐？直接修正👇</span>
                            </label>
                            <div className="flex items-center gap-2">
                                <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden focus-within:border-violet-400 focus-within:ring-1 focus-within:ring-violet-400">
                                    <span className="pl-2 text-xs text-slate-400 font-medium">宽</span>
                                    <input type="number" min="1" placeholder={gridParams.totalCols} value={overrideGrid.cols} onChange={(e) => setOverrideGrid(p => ({ ...p, cols: e.target.value }))} className="w-full p-1.5 md:p-2 text-sm font-bold text-slate-800 bg-transparent border-none focus:outline-none text-center" />
                                </div>
                                <span className="text-slate-400 font-bold text-sm">×</span>
                                <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden focus-within:border-violet-400 focus-within:ring-1 focus-within:ring-violet-400">
                                    <span className="pl-2 text-xs text-slate-400 font-medium">高</span>
                                    <input type="number" min="1" placeholder={gridParams.totalRows} value={overrideGrid.rows} onChange={(e) => setOverrideGrid(p => ({ ...p, rows: e.target.value }))} className="w-full p-1.5 md:p-2 text-sm font-bold text-slate-800 bg-transparent border-none focus:outline-none text-center" />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 游玩模式：色卡高亮列表 */}
            {step === 'play' && (
                <div className="w-full md:flex-1 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto bg-slate-50/50 p-2 md:p-3">
                    <div className="flex flex-row md:flex-col gap-2 md:gap-2 w-max md:w-full">
                        {colorStats.map(color => (
                            <button 
                                key={color.id}
                                onClick={() => setActiveColor(activeColor === color.id ? null : color.id)}
                                className={`shrink-0 w-[140px] md:w-full p-2 md:p-2.5 rounded-xl border flex items-center justify-between transition-all ${activeColor === color.id ? 'bg-violet-50 border-violet-400 shadow-sm ring-1 ring-violet-400' : 'bg-white border-slate-200 hover:border-violet-200 hover:bg-slate-50'}`}
                            >
                                <div className="flex items-center gap-2 md:gap-3">
                                    <div className="w-6 h-6 md:w-8 md:h-8 rounded md:rounded-lg border border-slate-200/50 shadow-sm" style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }} />
                                    <div className="flex flex-col items-start">
                                        <span className={`text-xs md:text-sm font-bold ${activeColor === color.id ? 'text-violet-800' : 'text-slate-700'} truncate max-w-[60px] md:max-w-none`}>{color.id}</span>
                                        <span className="text-[10px] text-slate-400 font-medium">需 {color.count} 颗</span>
                                    </div>
                                </div>
                                {activeColor === color.id && <Focus className="w-4 h-4 text-violet-500 mr-1 md:mr-0" />}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default ControlPanel;