import React, { useState, useRef, useEffect, useMemo } from 'react';
import { UploadCloud, Grid } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';

import ControlPanel from './components/ControlPanel';
import { getGridParams, extractColorsFromCanvas } from './utils/pinboardAlgorithms';

const PinBoardTab = ({ showToast }) => {
    // 1. 基础状态
    const [step, setStep] = useState('upload');
    const [rawImageSrc, setRawImageSrc] = useState(null);
    const [boardImageSrc, setBoardImageSrc] = useState(null);

    // 2. 定位坐标状态
    const [boardTL, setBoardTL] = useState({ x: 5, y: 5 });
    const [boardBR, setBoardBR] = useState({ x: 95, y: 95 });
    const [gridTL, setGridTL] = useState({ x: 40, y: 40 });
    const [gridBR, setGridBR] = useState({ x: 60, y: 60 });

    // 🚀 新增：用于存储用户手动修正的网格长宽
    const [overrideGrid, setOverrideGrid] = useState({ cols: '', rows: '' });

    // 3. 游玩与结果状态
    const [boardData, setBoardData] = useState([]);
    const [colorStats, setColorStats] = useState([]);
    const [activeColor, setActiveColor] = useState(null);

    // 4. Refs
    const rawImgRef = useRef(null);
    const boardImgRef = useRef(null);
    const highlightCanvasRef = useRef(null);

    // 🚀 修改：拦截算法推导，优先使用用户手动修正的值
    const gridParams = useMemo(() => {
        const baseParams = getGridParams(step, gridTL, gridBR);
        if (!baseParams) return null;

        const finalCols = parseInt(overrideGrid.cols) || baseParams.totalCols;
        const finalRows = parseInt(overrideGrid.rows) || baseParams.totalRows;

        return {
            ...baseParams,
            totalCols: finalCols,
            totalRows: finalRows,
            cellWidthPct: 100 / finalCols,
            cellHeightPct: 100 / finalRows
        };
    }, [gridTL, gridBR, step, overrideGrid]);

    // ---------------- 核心逻辑 ----------------

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            setRawImageSrc(event.target.result);
            setBoardTL({ x: 5, y: 5 }); setBoardBR({ x: 95, y: 95 });
            setOverrideGrid({ cols: '', rows: '' }); // 🚀 重新上传时清空手动修正
            setStep('board_tl');
            setBoardImageSrc(null); setBoardData([]); setColorStats([]); setActiveColor(null);
        };
        reader.readAsDataURL(file);
    };

    const handleImageClick = (e) => {
        const isBoardStep = step.startsWith('board_');
        const ref = isBoardStep ? rawImgRef.current : boardImgRef.current;
        if (!ref) return;
        const rect = ref.getBoundingClientRect();
        let x = ((e.clientX - rect.left) / rect.width) * 100;
        let y = ((e.clientY - rect.top) / rect.height) * 100;
        x = Math.max(0, Math.min(100, x)); y = Math.max(0, Math.min(100, y));

        if (step === 'board_tl') setBoardTL({ x, y });
        else if (step === 'board_br') setBoardBR({ x, y });
        else if (step === 'grid_tl') setGridTL({ x, y });
        else if (step === 'grid_br') setGridBR({ x, y });
    };

    // 🚀 优化：直接使用百分比步进，抛弃基于宽高的像素换算
    const nudgeCrosshair = (dxPct, dyPct) => {
        const safeAdd = (val, d) => Math.max(0, Math.min(100, val + d));

        if (step === 'board_tl') setBoardTL(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'board_br') setBoardBR(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'grid_tl') setGridTL(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
        else if (step === 'grid_br') setGridBR(p => ({ x: safeAdd(p.x, dxPct), y: safeAdd(p.y, dyPct) }));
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
        setStep('grid_tl');
    };

    const processColors = async () => {
        setStep('processing');
        if (showToast) showToast("⏳ 正在像素级提取色彩清单...");
        const { newBoardData, statsArray } = await extractColorsFromCanvas(boardImgRef.current, gridParams);
        setBoardData(newBoardData);
        setColorStats(statsArray);
        setStep('play');
    };

    // 渲染高亮遮罩逻辑
    useEffect(() => {
        if (step !== 'play' || !highlightCanvasRef.current || !gridParams) return;
        const canvas = highlightCanvasRef.current;
        const ctx = canvas.getContext('2d');
        const img = boardImgRef.current;
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (activeColor) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const cellW = canvas.width / gridParams.totalCols;
            const cellH = canvas.height / gridParams.totalRows;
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
    }, [activeColor, step, boardData, gridParams]);

    const isSelecting = step !== 'upload' && step !== 'play';
    const isBoardStep = step.startsWith('board_');
    const currentPos = step === 'board_tl' ? boardTL : (step === 'board_br' ? boardBR : (step === 'grid_tl' ? gridTL : gridBR));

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
                        {step === 'processing' && <div className="absolute inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center text-white font-bold animate-pulse">色彩识别中...</div>}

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
                                    <img ref={isBoardStep ? rawImgRef : boardImgRef} src={isBoardStep ? rawImageSrc : boardImageSrc} alt="图纸" className="block max-w-[95vw] md:max-w-[70vw] max-h-[80vh] md:max-h-[85vh] pointer-events-none rounded" />

                                    {isSelecting && (
                                        <>
                                            {/* 当前活动的光标十字线 */}
                                            <div className="absolute top-0 bottom-0 border-l border-violet-400 shadow-[0_0_2px_#fff]" style={{ left: `${currentPos.x}%` }} />
                                            <div className="absolute left-0 right-0 border-t border-violet-400 shadow-[0_0_2px_#fff]" style={{ top: `${currentPos.y}%` }} />
                                            <div className="absolute w-10 h-10 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 bg-violet-500/30 pointer-events-none z-10" style={{ left: `${currentPos.x}%`, top: `${currentPos.y}%` }} />

                                            {/* 🚀 新增：当正在定位右下角时，保留左上角的明确标识（带呼吸灯效果的绿点） */}
                                            {step.endsWith('_br') && (() => {
                                                const lockedTL = isBoardStep ? boardTL : gridTL;
                                                return (
                                                    <>
                                                        <div
                                                            className="absolute w-4 h-4 bg-emerald-500 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_8px_rgba(16,185,129,0.8)] pointer-events-none z-20 animate-pulse"
                                                            style={{ left: `${lockedTL.x}%`, top: `${lockedTL.y}%` }}
                                                        />
                                                        <div className="absolute bg-violet-500/20 border-2 border-violet-400/50 pointer-events-none z-0"
                                                            style={{
                                                                left: `${Math.min(lockedTL.x, currentPos.x)}%`,
                                                                top: `${Math.min(lockedTL.y, currentPos.y)}%`,
                                                                width: `${Math.abs(currentPos.x - lockedTL.x)}%`,
                                                                height: `${Math.abs(currentPos.y - lockedTL.y)}%`
                                                            }}
                                                        />
                                                    </>
                                                );
                                            })()}

                                            {/* 预览网格线 */}
                                            {step === 'grid_br' && gridParams && (
                                                <svg className="absolute inset-0 w-full h-full pointer-events-none z-20" xmlns="http://www.w3.org/2000/svg">
                                                    <g className="opacity-50 mix-blend-difference">
                                                        {Array.from({ length: gridParams.totalCols + 1 }).map((_, i) => (<line key={`gv-${i}`} x1={`${i * gridParams.cellWidthPct}%`} y1="0" x2={`${i * gridParams.cellWidthPct}%`} y2="100%" stroke="#fff" strokeWidth="0.5" />))}
                                                        {Array.from({ length: gridParams.totalRows + 1 }).map((_, i) => (<line key={`gh-${i}`} x1="0" y1={`${i * gridParams.cellHeightPct}%`} x2="100%" y2={`${i * gridParams.cellHeightPct}%`} stroke="#fff" strokeWidth="0.5" />))}
                                                    </g>
                                                </svg>
                                            )}
                                        </>
                                    )}

                                    {step === 'play' && <canvas ref={highlightCanvasRef} className="absolute top-0 left-0 w-full h-full pointer-events-none z-30 transition-opacity" style={{ opacity: activeColor ? 1 : 0 }} />}
                                </div>
                            </TransformComponent>
                        </TransformWrapper>
                    </div>

                    <ControlPanel
                        step={step} setStep={setStep}
                        isSelecting={isSelecting} isBoardStep={isBoardStep}
                        gridParams={gridParams} colorStats={colorStats}
                        activeColor={activeColor} setActiveColor={setActiveColor}
                        nudgeCrosshair={nudgeCrosshair}
                        extractBoardImage={extractBoardImage}
                        processColors={processColors}
                        overrideGrid={overrideGrid}      // 🚀 传入修正状态
                        setOverrideGrid={setOverrideGrid} // 🚀 传入修改方法
                    />
                </div>
            )}
        </div>
    );
};

export default PinBoardTab;