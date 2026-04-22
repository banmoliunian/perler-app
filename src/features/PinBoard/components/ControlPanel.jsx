import React, { useMemo } from 'react';
import { Target, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, CheckCircle2, Play, Palette, XCircle, Focus, Sparkles, ShieldCheck, AlertTriangle, ListChecks } from 'lucide-react';

const ControlPanel = ({
    step, setStep, isSelecting, 
    gridInput, setGridInput,
    legendData, colorStats, setColorStats,
    activeColor, setActiveColor,
    nudgeCrosshair, extractAndAnalyzeLegend, extractBoardImage, processColors,
    aiProvider, setAiProvider
}) => {

    const getStepTitle = () => {
        if (step.startsWith('legend_')) return '① 框选图纸边缘清单';
        if (step === 'analyzing_legend') return 'AI 视觉分析中...';
        if (step === 'confirm_legend') return '① 核对 AI 提取结果';
        if (step.startsWith('board_')) return '② 框选图纸有效网格';
        if (step === 'input_grid') return '③ 输入网格物理数量';
        if (step === 'processing') return '端侧像素推理中...';
        if (step === 'verify_data') return '④ 像素与清单双重核对';
        return '';
    };

    const verifyList = useMemo(() => {
        if (step !== 'verify_data') return [];
        const merged = {};
        
        colorStats.forEach(c => {
            if (c.id !== 'EMPTY') merged[c.id] = { id: c.id, localCount: c.count, aiCount: 0, rgb: c.rgb };
        });
        
        legendData.forEach(l => {
            if (merged[l.id]) merged[l.id].aiCount = l.count;
            else merged[l.id] = { id: l.id, localCount: 0, aiCount: l.count, rgb: [200,200,200] }; 
        });

        return Object.values(merged).sort((a, b) => Math.max(b.localCount, b.aiCount) - Math.max(a.localCount, a.aiCount));
    }, [step, colorStats, legendData]);

    return (
        <div className="shrink-0 w-full md:w-80 lg:w-96 bg-white flex flex-col border-t md:border-t-0 md:border-l border-slate-200 z-10 shadow-[0_-10px_20px_rgba(0,0,0,0.1)] md:shadow-none max-h-[45vh] md:max-h-none md:h-full transition-all relative">
            
            {/* ================= 头部区域 ================= */}
            <div className="p-2 md:p-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/50 shrink-0">
                {step !== 'play' ? (
                    <>
                        <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5">
                                {(step === 'analyzing_legend' || step === 'processing') ? (
                                    <Sparkles className="w-4 h-4 text-violet-500 animate-pulse shrink-0" />
                                ) : step === 'confirm_legend' ? (
                                    <ListChecks className="w-4 h-4 text-violet-600 shrink-0" />
                                ) : (
                                    <Target className="w-4 h-4 text-violet-600 animate-pulse shrink-0" />
                                )}
                                <h3 className="font-bold text-slate-800 text-xs md:text-sm whitespace-nowrap truncate">
                                    {getStepTitle()}
                                </h3>
                            </div>
                        </div>

                        {/* 动态顶部操作按钮 */}
                        <div className="flex items-center gap-1.5 md:gap-2 shrink-0 ml-2">
                            {step.endsWith('_tl') && (
                                <button onClick={() => setStep(step === 'legend_tl' ? 'legend_br' : 'board_br')} className="px-3 py-1.5 text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg shadow-sm transition-all active:scale-95">
                                    下一步 <ChevronRight className="w-3 h-3 inline -mt-0.5" />
                                </button>
                            )}
                            {step === 'legend_br' && (
                                <>
                                    <select 
                                        value={aiProvider} 
                                        onChange={(e) => setAiProvider(e.target.value)}
                                        className="px-2 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg outline-none cursor-pointer hover:bg-slate-200 transition-colors hidden md:block"
                                    >
                                        <option value="qwen">千问</option>
                                        <option value="zhipu">智谱</option>
                                    </select>
                                    <button onClick={() => setStep('legend_tl')} className="px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-200 rounded-lg">重选</button>
                                    <button onClick={extractAndAnalyzeLegend} className="px-3 py-1.5 text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg shadow-sm">提取清单</button>
                                </>
                            )}
                            {step === 'board_br' && (
                                <>
                                    <button onClick={() => setStep('board_tl')} className="px-2.5 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-200 rounded-lg">重选</button>
                                    <button onClick={extractBoardImage} className="px-3 py-1.5 text-xs font-bold bg-violet-600 text-white hover:bg-violet-700 rounded-lg shadow-sm">锁定图纸</button>
                                </>
                            )}
                            {step === 'verify_data' && (
                                <button onClick={() => setStep('play')} className="px-3 py-1.5 text-xs font-bold bg-emerald-500 text-white hover:bg-emerald-600 rounded-lg shadow-sm flex items-center transition-all active:scale-95">
                                    确认无误，开拼 <Play className="w-3 h-3 ml-1 fill-current" />
                                </button>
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
                        </div>
                        <button onClick={() => setStep('upload')} className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-bold transition-colors flex items-center shrink-0 ml-2">
                            <XCircle className="w-3 h-3 mr-1" /> 退出
                        </button>
                    </>
                )}
            </div>

            {/* ================= 内容区域 ================= */}
            <div className="flex-1 min-h-0 flex flex-col p-2 pb-6 md:p-4 overflow-y-auto overscroll-contain gap-2">
                
                {isSelecting && (
                    <div className="shrink-0 flex flex-col bg-slate-50 p-1.5 md:p-3 rounded-lg border border-slate-100 mt-auto">
                        <span className="text-[9px] md:text-[10px] font-bold text-slate-400 mb-1.5 text-center">像素级微调手柄 (按Shift大步)</span>
                        <div className="flex w-full gap-1 md:gap-1.5 p-1 bg-white rounded-lg shadow-sm border border-slate-200">
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? -0.5 : -0.05)} className="flex-1 py-2 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded flex justify-center"><ChevronUp className="w-4 h-4 md:w-5 md:h-5"/></button>
                            <button onClick={(e) => nudgeCrosshair(0, e.shiftKey ? 0.5 : 0.05)} className="flex-1 py-2 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded flex justify-center"><ChevronDown className="w-4 h-4 md:w-5 md:h-5"/></button>
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? -0.5 : -0.05, 0)} className="flex-1 py-2 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded flex justify-center"><ChevronLeft className="w-4 h-4 md:w-5 md:h-5"/></button>
                            <button onClick={(e) => nudgeCrosshair(e.shiftKey ? 0.5 : 0.05, 0)} className="flex-1 py-2 bg-slate-50 hover:bg-violet-100 active:bg-violet-200 text-slate-700 rounded flex justify-center"><ChevronRight className="w-4 h-4 md:w-5 md:h-5"/></button>
                        </div>
                        {step === 'legend_br' && (
                            <div className="mt-2 flex items-center justify-center gap-2 md:hidden">
                                <span className="text-[10px] text-slate-500">AI模型:</span>
                                <select value={aiProvider} onChange={(e) => setAiProvider(e.target.value)} className="px-2 py-1 text-[10px] font-bold text-slate-600 bg-white border border-slate-200 rounded outline-none">
                                    <option value="qwen">通义千问</option>
                                    <option value="zhipu">智谱 GLM</option>
                                </select>
                            </div>
                        )}
                    </div>
                )}

                {step === 'confirm_legend' && (
                    <div className="flex-1 flex flex-col gap-3">
                        <div className="p-3 bg-violet-50 rounded-xl border border-violet-100 flex-1 flex flex-col min-h-0">
                            <h4 className="text-xs font-bold text-violet-800 mb-2 flex items-center justify-between shrink-0">
                                <span>📋 识别结果预览</span>
                                <span className="text-[10px] bg-violet-200 px-2 py-0.5 rounded-full text-violet-700">共 {legendData.length} 项</span>
                            </h4>
                            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                                {legendData.length > 0 ? (
                                    legendData.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-white p-2.5 rounded-lg border border-violet-100 shadow-sm">
                                            <span className="text-xs font-bold text-slate-700">{item.id}</span>
                                            <span className="text-[10px] text-slate-500 font-medium bg-slate-50 px-2 py-0.5 rounded">需 {item.count} 颗</span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                                        <AlertTriangle className="w-8 h-8 opacity-50" />
                                        <p className="text-xs">未识别到任何色号数据</p>
                                    </div>
                                )}
                            </div>
                        </div>
                        
                        <div className="mt-auto flex gap-2 shrink-0">
                            <button onClick={() => setStep('legend_tl')} className="flex-1 py-3 md:py-4 bg-slate-100 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-200 transition-colors">重新框选</button>
                            <button onClick={() => setStep('board_tl')} className="flex-1 py-3 md:py-4 bg-violet-600 text-white text-xs font-bold rounded-xl shadow-md hover:bg-violet-700 transition-colors flex items-center justify-center">
                                确认无误，下一步 <ChevronRight className="w-3 h-3 ml-1" />
                            </button>
                        </div>
                    </div>
                )}

                {/* 阶段 3: 手动输入绝对网格数 */}
                {step === 'input_grid' && (
                    <div className="flex-1 flex flex-col justify-center gap-4">
                        <div className="p-4 bg-violet-50 rounded-xl border border-violet-100 text-center">
                            <h4 className="text-sm font-bold text-violet-800 mb-2">告诉 AI 图纸的真实物理尺寸</h4>
                            <p className="text-xs text-violet-600/80 mb-4">输入图纸实际包含多少列和多少行，我们将为您生成 100% 贴合的虚拟网格。</p>
                            
                            <div className="flex items-center gap-2 max-w-[200px] mx-auto">
                                <div className="flex-1 bg-white border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 ring-violet-400">
                                    <span className="block text-[10px] text-slate-400 text-center pt-1">列(宽)</span>
                                    {/* 🚀 改动：添加清晰的占位提示 */}
                                    <input type="number" min="1" placeholder="例如: 50" value={gridInput.cols} onChange={(e) => setGridInput(p => ({ ...p, cols: e.target.value }))} className="w-full p-1 pb-2 text-sm font-bold text-center bg-transparent outline-none placeholder:text-slate-200 placeholder:font-normal" />
                                </div>
                                <span className="font-bold text-slate-300">×</span>
                                <div className="flex-1 bg-white border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 ring-violet-400">
                                    <span className="block text-[10px] text-slate-400 text-center pt-1">行(高)</span>
                                    {/* 🚀 改动：添加清晰的占位提示 */}
                                    <input type="number" min="1" placeholder="例如: 50" value={gridInput.rows} onChange={(e) => setGridInput(p => ({ ...p, rows: e.target.value }))} className="w-full p-1 pb-2 text-sm font-bold text-center bg-transparent outline-none placeholder:text-slate-200 placeholder:font-normal" />
                                </div>
                            </div>
                        </div>
                        {/* 🚀 改动：当未输入完毕时置灰按钮并禁用 */}
                        <button 
                            onClick={processColors} 
                            disabled={!gridInput.cols || !gridInput.rows}
                            className={`w-full py-3 md:py-4 font-bold rounded-xl flex items-center justify-center transition-all active:scale-95 ${
                                (!gridInput.cols || !gridInput.rows) 
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' 
                                : 'bg-violet-600 text-white hover:bg-violet-700 shadow-lg'
                            }`}
                        >
                            <Sparkles className="w-4 h-4 mr-2" /> 开始像素推理
                        </button>
                    </div>
                )}

                {step === 'verify_data' && (
                    <div className="flex-1 flex flex-col gap-2 min-h-0">
                        <div className="flex items-center justify-between px-1 shrink-0">
                            <span className="text-[10px] font-bold text-slate-500">端侧扫描 vs AI提取清单</span>
                            <span className="text-[10px] font-bold text-violet-500 bg-violet-100 px-2 py-0.5 rounded-full">交叉验证比对</span>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                            {verifyList.map(item => {
                                const hasAI = item.aiCount > 0;
                                const diff = Math.abs(item.localCount - item.aiCount);
                                const isWarning = hasAI && diff > 2; 

                                return (
                                    <div key={item.id} className={`p-2.5 rounded-xl border flex items-center justify-between ${isWarning ? 'border-amber-300 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
                                        <div className="flex items-center gap-3">
                                            <div className="w-6 h-6 rounded border border-black/10 shadow-sm" style={{ backgroundColor: `rgb(${item.rgb.join(',')})` }} />
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-slate-800">{item.id}</span>
                                                <span className="text-[9px] text-slate-500">
                                                    实际扫描: <b className="text-slate-700">{item.localCount}</b> 颗
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end gap-1">
                                            {isWarning ? <AlertTriangle className="w-4 h-4 text-amber-500" /> : <ShieldCheck className="w-4 h-4 text-emerald-500" />}
                                            <span className="text-[9px] text-slate-500">
                                                图例规定: <b className={isWarning ? 'text-amber-600' : 'text-emerald-600'}>{hasAI ? item.aiCount : '未写明'}</b>
                                            </span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}

                {step === 'play' && (
                    <div className="flex flex-row md:flex-col gap-2 w-max md:w-full h-full pb-4">
                        {colorStats.filter(c => c.id !== 'EMPTY').map(color => (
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
                )}
            </div>
        </div>
    );
};

export default ControlPanel;