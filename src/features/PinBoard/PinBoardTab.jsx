import React, { useState, useRef, useEffect, useMemo } from 'react';
import { UploadCloud } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';

import ControlPanel from './components/ControlPanel';
import { getGridParams, extractColorsFromCanvas } from './utils/pinboardAlgorithms';

const PinBoardTab = ({ showToast }) => {
    const [step, setStep] = useState('upload');
    const [rawImageSrc, setRawImageSrc] = useState(null);
    const [boardImageSrc, setBoardImageSrc] = useState(null);

    // AI 模型选择状态
    const [aiProvider, setAiProvider] = useState('qwen');

    // 定位坐标状态：图例与有效图纸
    const [legendTL, setLegendTL] = useState({ x: 5, y: 5 });
    const [legendBR, setLegendBR] = useState({ x: 25, y: 95 });
    const [boardTL, setBoardTL] = useState({ x: 30, y: 5 });
    const [boardBR, setBoardBR] = useState({ x: 95, y: 95 });

    // 用户强制输入的网格绝对长宽
    const [gridInput, setGridInput] = useState({ cols: '52', rows: '69' });

    // 双重校验数据
    const [legendData, setLegendData] = useState([]); 
    const [boardData, setBoardData] = useState([]);
    const [colorStats, setColorStats] = useState([]);
    const [activeColor, setActiveColor] = useState(null);

    const rawImgRef = useRef(null);
    const boardImgRef = useRef(null);
    const highlightCanvasRef = useRef(null);

    const gridParams = useMemo(() => {
        if (!gridInput.cols || !gridInput.rows) return null;
        return getGridParams(boardTL, boardBR, gridInput.cols, gridInput.rows);
    }, [boardTL, boardBR, gridInput]);

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            setRawImageSrc(event.target.result);
            setLegendTL({ x: 5, y: 5 }); setLegendBR({ x: 25, y: 95 });
            setBoardTL({ x: 30, y: 5 }); setBoardBR({ x: 95, y: 95 });
            setGridInput({ cols: '52', rows: '69' });
            setLegendData([]); setBoardData([]); setColorStats([]); setActiveColor(null);
            setStep('legend_tl');
        };
        reader.readAsDataURL(file);
    };

    const handleImageClick = (e) => {
        const isRawStep = ['legend_tl', 'legend_br', 'board_tl', 'board_br'].includes(step);
        const ref = isRawStep ? rawImgRef.current : boardImgRef.current;
        if (!ref) return;
        const rect = ref.getBoundingClientRect();
        let x = ((e.clientX - rect.left) / rect.width) * 100;
        let y = ((e.clientY - rect.top) / rect.height) * 100;
        x = Math.max(0, Math.min(100, x)); y = Math.max(0, Math.min(100, y));

        if (step === 'legend_tl') setLegendTL({ x, y });
        else if (step === 'legend_br') setLegendBR({ x, y });
        else if (step === 'board_tl') setBoardTL({ x, y });
        else if (step === 'board_br') setBoardBR({ x, y });
    };

    const nudgeCrosshair = (dxPct, dyPct) => {
        const safeAdd = (val, d) => Math.max(0, Math.min(100, val + d));
        if (step === 'legend_tl') setLegendTL(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'legend_br') setLegendBR(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'board_tl') setBoardTL(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'board_br') setBoardBR(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
    };

    const extractAndAnalyzeLegend = async () => {
        setStep('analyzing_legend');
        if (showToast) showToast(`🤖 正在使用 ${aiProvider === 'qwen' ? '千问' : '智谱'} 识别图纸清单...`);

        const image = rawImgRef.current;
        const startX = Math.min(legendTL.x, legendBR.x) / 100;
        const startY = Math.min(legendTL.y, legendBR.y) / 100;
        const endX = Math.max(legendTL.x, legendBR.x) / 100;
        const endY = Math.max(legendTL.y, legendBR.y) / 100;

        const canvas = document.createElement('canvas');
        canvas.width = (endX - startX) * image.naturalWidth;
        canvas.height = (endY - startY) * image.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, startX * image.naturalWidth, startY * image.naturalHeight, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

        const base64Url = canvas.toDataURL('image/jpeg', 0.8);
        const base64Raw = base64Url.split(',')[1];

        try {
            const res = await fetch('/api/analyze-image', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // 🚀 使用用户选择的模型
                body: JSON.stringify({ mimeType: 'image/jpeg', base64Raw, aiProvider }) 
            });
            if (!res.ok) throw new Error('API 请求失败');
            const data = await res.json();
            const parsed = JSON.parse(data.result);
            setLegendData(parsed.items || []);
            
            if (showToast) showToast(`✅ 成功提取 ${parsed.items?.length || 0} 种清单颜色！`);
            // 🚀 改动：识别成功后进入确认步骤，而不是直接跳到画板
            setStep('confirm_legend');
        } catch (err) {
            console.error("AI 识别失败:", err);
            if (showToast) showToast("⚠️ AI 识别失败，请重试");
            setStep('legend_br'); // 识别失败退回图例选取页面
        }
    };

    const extractBoardImage = async () => {
        const image = rawImgRef.current;
        if (!image) return;
        const startX = Math.min(boardTL.x, boardBR.x) / 100;
        const startY = Math.min(boardTL.y, boardBR.y) / 100;
        const endX = Math.max(boardTL.x, boardBR.x) / 100;
        const endY = Math.max(boardTL.y, boardBR.y) / 100;

        const canvas = document.createElement('canvas');
        canvas.width = (endX - startX) * image.naturalWidth;
        canvas.height = (endY - startY) * image.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, startX * image.naturalWidth, startY * image.naturalHeight, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

        setBoardImageSrc(canvas.toDataURL('image/jpeg', 1.0));
        setStep('input_grid');
    };

    const processColors = async () => {
        setStep('processing');
        if (showToast) showToast("⏳ 正在端侧像素级提取色彩...");
        
        const localGridParams = {
            totalCols: parseInt(gridInput.cols),
            totalRows: parseInt(gridInput.rows)
        };

        // 🚀 核心改动：把 AI 提取的图例清单 legendData 作为第三个参数喂给算法！
        const { newBoardData, statsArray } = await extractColorsFromCanvas(boardImgRef.current, localGridParams, legendData);
        setBoardData(newBoardData);
        setColorStats(statsArray);
        
        setStep('verify_data'); 
    };

    useEffect(() => {
        if (step !== 'play' || !highlightCanvasRef.current || !gridInput) return;
        const canvas = highlightCanvasRef.current;
        const ctx = canvas.getContext('2d');
        const img = boardImgRef.current;
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (activeColor) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const cellW = canvas.width / parseInt(gridInput.cols);
            const cellH = canvas.height / parseInt(gridInput.rows);
            boardData.forEach((row, r) => {
                row.forEach((colorId, c) => {
                    if (colorId === activeColor) {
                        const x = c * cellW; const y = r * cellH;
                        ctx.clearRect(x, y, cellW, cellH);
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
                        ctx.lineWidth = Math.max(1, canvas.width / 500);
                        ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, cellW - ctx.lineWidth, cellH - ctx.lineWidth);
                    }
                });
            });
        }
    }, [activeColor, step, boardData, gridInput]);

    const isSelecting = ['legend_tl', 'legend_br', 'board_tl', 'board_br'].includes(step);
    const isRawStep = ['legend_tl', 'legend_br', 'analyzing_legend', 'confirm_legend', 'board_tl', 'board_br'].includes(step);
    
    const getCurrentPos = () => {
        if (step === 'legend_tl') return legendTL;
        if (step === 'legend_br') return legendBR;
        if (step === 'board_tl') return boardTL;
        if (step === 'board_br') return boardBR;
        return {x: 0, y: 0};
    };
    const currentPos = getCurrentPos();

    return (
        <div className="animate-in fade-in flex flex-col h-[82dvh] md:h-[85vh]">
            {step === 'upload' ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 bg-white rounded-2xl border border-slate-200">
                    <label className="w-full max-w-2xl h-64 border-3 border-dashed border-violet-200 rounded-3xl bg-violet-50/50 hover:bg-violet-50 hover:border-violet-400 cursor-pointer flex flex-col items-center justify-center transition-all">
                        <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                        <UploadCloud className="w-12 h-12 text-violet-500 mb-4" />
                        <h3 className="text-lg font-bold text-violet-900">点击上传拼豆图纸</h3>
                    </label>
                </div>
            ) : (
                <div className="flex-1 bg-white md:bg-slate-900 rounded-xl md:rounded-2xl shadow-2xl border border-slate-200 md:border-slate-800 overflow-hidden flex flex-col md:flex-row min-h-0 relative">

                    <div className="flex-1 relative overflow-hidden bg-slate-900 cursor-move touch-none min-h-[50vh] md:min-h-0">
                        {(step === 'processing' || step === 'analyzing_legend') && (
                            <div className="absolute inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center text-white font-bold animate-pulse">
                                {step === 'analyzing_legend' ? 'AI 图例识别中...' : '端侧像素推理中...'}
                            </div>
                        )}

                        <TransformWrapper
                            initialScale={0.9}
                            minScale={0.1}
                            maxScale={20}
                            centerOnInit={true}
                            wheel={{ step: 0.012, smoothStep: true }}
                            pinch={{ step: 2 }}
                        >
                            <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }} contentStyle={{ minWidth: "100%", minHeight: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: "4rem" }}>
                                <div className="relative inline-block shadow-2xl" onClick={isSelecting ? handleImageClick : undefined}>
                                    <img ref={isRawStep ? rawImgRef : boardImgRef} src={isRawStep ? rawImageSrc : boardImageSrc} alt="图纸" className="block max-w-[95vw] md:max-w-[70vw] max-h-[80vh] md:max-h-[85vh] pointer-events-none rounded" />

                                    {isSelecting && (
                                        <>
                                            <div className="absolute top-0 bottom-0 border-l border-violet-400 shadow-[0_0_2px_#fff]" style={{ left: `${currentPos.x}%` }} />
                                            <div className="absolute left-0 right-0 border-t border-violet-400 shadow-[0_0_2px_#fff]" style={{ top: `${currentPos.y}%` }} />
                                            <div className="absolute w-10 h-10 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 bg-violet-500/30 pointer-events-none z-10" style={{ left: `${currentPos.x}%`, top: `${currentPos.y}%` }} />

                                            {(step === 'legend_br' || step === 'board_br') && (() => {
                                                const lockedTL = step === 'legend_br' ? legendTL : boardTL;
                                                return (
                                                    <>
                                                        <div className="absolute w-4 h-4 bg-emerald-500 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_8px_rgba(16,185,129,0.8)] pointer-events-none z-20 animate-pulse"
                                                            style={{ left: `${lockedTL.x}%`, top: `${lockedTL.y}%` }} />
                                                        <div className="absolute bg-violet-500/20 border-2 border-violet-400/50 pointer-events-none z-0"
                                                            style={{
                                                                left: `${Math.min(lockedTL.x, currentPos.x)}%`,
                                                                top: `${Math.min(lockedTL.y, currentPos.y)}%`,
                                                                width: `${Math.abs(currentPos.x - lockedTL.x)}%`,
                                                                height: `${Math.abs(currentPos.y - lockedTL.y)}%`
                                                            }} />
                                                    </>
                                                );
                                            })()}
                                        </>
                                    )}

                                    {/* 确认阶段保留选框展示，但不允许修改 */}
                                    {step === 'confirm_legend' && (
                                        <>
                                            <div className="absolute bg-violet-500/20 border-2 border-violet-400/50 pointer-events-none z-0"
                                                style={{
                                                    left: `${Math.min(legendTL.x, legendBR.x)}%`, top: `${Math.min(legendTL.y, legendBR.y)}%`,
                                                    width: `${Math.abs(legendBR.x - legendTL.x)}%`, height: `${Math.abs(legendBR.y - legendTL.y)}%`
                                                }} />
                                        </>
                                    )}

                                    {step === 'play' && <canvas ref={highlightCanvasRef} className="absolute top-0 left-0 w-full h-full pointer-events-none z-30 transition-opacity" style={{ opacity: activeColor ? 1 : 0 }} />}
                                </div>
                            </TransformComponent>
                        </TransformWrapper>
                    </div>

                    <ControlPanel
                        step={step} setStep={setStep}
                        isSelecting={isSelecting} 
                        gridInput={gridInput} setGridInput={setGridInput}
                        legendData={legendData}
                        colorStats={colorStats} setColorStats={setColorStats}
                        activeColor={activeColor} setActiveColor={setActiveColor}
                        nudgeCrosshair={nudgeCrosshair}
                        extractAndAnalyzeLegend={extractAndAnalyzeLegend}
                        extractBoardImage={extractBoardImage}
                        processColors={processColors}
                        aiProvider={aiProvider} setAiProvider={setAiProvider} // 🚀 传入 AI 提供商参数
                    />
                </div>
            )}
        </div>
    );
};

export default PinBoardTab;