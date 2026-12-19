import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Upload, Crop, Settings, SlidersHorizontal, ChevronDown, ChevronUp, RefreshCw, Download, Grid3X3, Palette, ImageIcon, Sparkles, X, ArrowRight, FlipHorizontal } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { drawCheckerboard } from '../../utils/canvasUtils';
import SuperBoard from './SuperBoard';

const GeneratorTab = ({
    generatorHook,
    onUploadImage,
    onOpenCrop,
    onExport,
    openColorPicker
}) => {
    const {
        imageSrc, patternGrid, isProcessing, beadStats, colorStats,
        beadWidth, setBeadWidth, activePreset, handlePresetClick,
        colorLimit, setColorLimit, noiseThreshold, setNoiseThreshold,
        edgeEnhance, setEdgeEnhance, despeckle, setDespeckle,
        ditherMode, setDitherMode, autoRemoveBg, setAutoRemoveBg,
        excludedColors, setExcludedColors, applyGlobalColorReplace,
        toggleMirror
    } = generatorHook;

    const [showGrid, setShowGrid] = useState(true);
    const [showBeadId, setShowBeadId] = useState(true);
    const [addWatermark, setAddWatermark] = useState(true);

    const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
    const [colorReplaceMode, setColorReplaceMode] = useState('filter');
    const [isSuperEditMode, setIsSuperEditMode] = useState(false);

    const [replaceFromId, setReplaceFromId] = useState('');
    const [replaceToId, setReplaceToId] = useState('');

    const canvasRef = useRef(null);
    const scrollContainerRef = useRef(null);

    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    const { attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

    useEffect(() => {
        const cleanup = attachZoomGestures(scrollContainerRef.current, canvasRef);
        return () => { if (cleanup) cleanup(); };
    }, [attachZoomGestures]);

    // === 🚀 彻底优化的主画布渲染逻辑 ===
    const drawMainCanvas = useCallback(() => {
        const targetRef = canvasRef;
        if (!patternGrid || !targetRef.current) return;
        const canvas = targetRef.current;
        
        // 🚀 优化 0: 关闭 alpha 通道，告诉浏览器此 Canvas 不透明，加速底层混合计算
        const ctx = canvas.getContext('2d', { alpha: false }); 
        const beadHeight = patternGrid.length;
        if (beadHeight === 0) return;
        const beadWidth = patternGrid[0].length;

        const cellSize = 24;
        const axisOffset = 30;
        const gridW = beadWidth * cellSize;
        const gridH = beadHeight * cellSize;

        const legendItemW = 75;
        const legendItemH = 80;
        const legendPaddingTop = 60;
        const legendPaddingBottom = 40;
        const canvasW = Math.max(gridW + axisOffset + 40, 800);
        let canvasH = axisOffset + gridH + 20;

        const legendCols = Math.floor((canvasW - 40) / legendItemW);
        const legendRows = Math.ceil(colorStats.length / legendCols) || 0;
        canvasH += legendRows * legendItemH + legendPaddingTop + legendPaddingBottom;

        canvas.width = canvasW;
        canvas.height = canvasH;
        setCanvasPhysicalSize({ w: canvasW, h: canvasH });

        // 背景打底
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        // 🚀 核心优化 1：离屏 Canvas (Sprite) 预渲染文字
        // 为当前用到的几十个色号各自生成一个带有文字的微型 Canvas (字帖)
        const textSprites = {};
        if (showBeadId) {
            colorStats.forEach(color => {
                const sprite = document.createElement('canvas');
                sprite.width = cellSize;
                sprite.height = cellSize;
                const sCtx = sprite.getContext('2d');
                sCtx.textAlign = 'center';
                sCtx.textBaseline = 'middle';
                sCtx.font = 'bold 11px Arial';
                const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
                sCtx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                sCtx.fillText(color.id, cellSize / 2, cellSize / 2);
                textSprites[color.id] = sprite;
            });
        }

        // 🚀 核心优化 2：批量渲染色块，用 drawImage 贴图代替 fillText
        for (let y = 0; y < beadHeight; y++) {
            for (let x = 0; x < beadWidth; x++) {
                const color = patternGrid[y][x];
                if (!color) continue;
                const px = axisOffset + x * cellSize;
                const py = axisOffset + y * cellSize;
                
                ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
                ctx.fillRect(px, py, cellSize, cellSize);

                // drawImage 走 GPU 位图拷贝，比让 CPU 实时渲染矢量文字快上百倍！
                if (showBeadId && textSprites[color.id]) {
                    ctx.drawImage(textSprites[color.id], px, py);
                }
            }
        }

        // 🚀 核心优化 3：将网格线的绘制分层打包 (Path Batching)
        // 摒弃 200 次繁琐的 stroke() 调用，全量打包后只进行 3 次 stroke()
        if (showGrid) {
            ctx.font = '10px Arial';
            ctx.fillStyle = '#666666';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const normalPath = new Path2D();
            const dashPath = new Path2D();
            const boldPath = new Path2D();

            for (let x = 0; x <= beadWidth; x++) {
                const px = axisOffset + x * cellSize;
                const p = (x % 10 === 0) ? boldPath : (x % 5 === 0) ? dashPath : normalPath;
                p.moveTo(px + 0.5, axisOffset + 0.5);
                p.lineTo(px + 0.5, axisOffset + gridH + 0.5);

                if (x < beadWidth) {
                    ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10);
                }
            }

            for (let y = 0; y <= beadHeight; y++) {
                const py = axisOffset + y * cellSize;
                const p = (y % 10 === 0) ? boldPath : (y % 5 === 0) ? dashPath : normalPath;
                p.moveTo(axisOffset + 0.5, py + 0.5);
                p.lineTo(axisOffset + gridW + 0.5, py + 0.5);

                if (y < beadHeight) {
                    ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2);
                }
            }

            // 批量渲染普通线
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 1;
            ctx.stroke(normalPath);

            // 批量渲染虚线
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)';
            ctx.lineWidth = 1.5;
            ctx.stroke(dashPath);

            // 批量渲染主刻度线
            ctx.setLineDash([]);
            ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)';
            ctx.lineWidth = 2;
            ctx.stroke(boldPath);
        }

        // 绘制底部图例
        const legendStartY = axisOffset + gridH + legendPaddingTop;
        const legendStartX = 25;

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(15, legendStartY - 40, canvasW - 30, legendRows * legendItemH + 60);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.strokeRect(15, legendStartY - 40, canvasW - 30, legendRows * legendItemH + 60);
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🎨 用料清单 (Legend)', 30, legendStartY - 15);
        ctx.textAlign = 'center';

        colorStats.forEach((color, i) => {
            const col = i % legendCols, row = Math.floor(i / legendCols);
            const px = legendStartX + col * legendItemW, py = legendStartY + row * legendItemH;
            ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(px + 10, py, legendItemW - 20, legendItemW - 25, 8);
            else ctx.rect(px + 10, py, legendItemW - 20, legendItemW - 25);
            ctx.fill();

            const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
            ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
            ctx.font = 'bold 12px Arial';
            ctx.fillText(color.id, px + legendItemW / 2, py + (legendItemW - 25) / 2);
            ctx.fillStyle = '#334155';
            ctx.font = '13px Arial';
            ctx.fillText(`x${color.count}`, px + legendItemW / 2, py + legendItemW - 5);
        });

    }, [patternGrid, showGrid, showBeadId, colorStats]);

    useEffect(() => {
        drawMainCanvas();
    }, [drawMainCanvas]);

    const handleExportClick = () => {
        if (!canvasRef.current) return;
        const sourceCanvas = canvasRef.current;
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = sourceCanvas.width;
        tempCanvas.height = sourceCanvas.height;
        const tCtx = tempCanvas.getContext('2d');
        tCtx.drawImage(sourceCanvas, 0, 0);

        if (addWatermark) {
            tCtx.save();
            const baseFontSize = Math.max(14, Math.floor(tempCanvas.width / 45));
            tCtx.font = `bold ${baseFontSize}px sans-serif`;
            tCtx.fillStyle = 'rgba(79, 70, 229, 0.7)';
            tCtx.textAlign = 'right';
            tCtx.textBaseline = 'bottom';
            tCtx.fillText('【半墨の工作台】', tempCanvas.width - 20, tempCanvas.height - 20);

            tCtx.translate(tempCanvas.width / 2, tempCanvas.height / 2);
            tCtx.rotate(-Math.PI / 6);
            tCtx.font = `bold ${baseFontSize * 4}px sans-serif`;
            tCtx.textAlign = 'center';
            tCtx.textBaseline = 'middle';
            tCtx.lineWidth = 4;
            tCtx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
            tCtx.strokeText('【半墨の工作台】', 0, 0);
            tCtx.fillStyle = 'rgba(15, 23, 42, 0.2)';
            tCtx.fillText('【半墨の工作台】', 0, 0);
            tCtx.restore();
        }

        const link = document.createElement('a');
        link.download = `perler-pattern-${beadWidth}x${beadStats.height}.png`;
        link.href = tempCanvas.toDataURL('image/png');
        link.click();

        if (onExport) onExport();
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 md:gap-8 animate-in fade-in duration-300">

            {/* --- 左侧设置栏 --- */}
            <div className="lg:col-span-1 bg-white p-4 md:p-5 rounded-xl md:rounded-2xl shadow-sm border border-slate-200 h-fit relative overflow-hidden flex flex-col gap-6">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-400 to-indigo-500"></div>

                {/* 1. 照片上传与裁剪 */}
                <div>
                    <label className="block text-sm font-bold text-slate-800 mb-1.5">1. 选择待转换的照片</label>
                    <p className="text-[10px] md:text-xs text-indigo-500/90 mb-3 font-medium leading-snug bg-indigo-50/50 p-2 rounded-lg border border-indigo-100/50">
                        💡 进阶技巧：推荐先使用 AI 工具（如豆包）并添加关键词“<b className="text-indigo-600">像素风</b>”预处理原图，再上传转换效果更完美！
                    </p>
                    <div className="flex gap-2">
                        <label className="flex-1 flex flex-col items-center justify-center h-20 md:h-24 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 hover:border-indigo-300 transition-colors">
                            <Upload className="w-5 h-5 text-slate-400 mb-1" />
                            <p className="text-xs text-slate-500 font-medium">点击上传</p>
                            <input type="file" className="hidden" accept="image/*" onChange={onUploadImage} />
                        </label>
                        {imageSrc && (
                            <button onClick={onOpenCrop} className="flex-1 flex flex-col items-center justify-center h-20 md:h-24 border border-indigo-200 bg-indigo-50 rounded-xl shadow-sm hover:bg-indigo-100 transition-colors">
                                <Crop className="w-5 h-5 text-indigo-500 mb-1" />
                                <p className="text-xs text-indigo-700 font-medium">重新裁剪</p>
                            </button>
                        )}
                    </div>
                </div>

                {/* 2. 高级转换设置 */}
                <div className="pt-4 border-t border-slate-200">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center mb-3">
                        <Settings className="w-4 h-4 mr-1.5 text-indigo-500" /> 2. 高级转换设置
                    </h3>

                    <div className="space-y-5">
                        <div className="space-y-1.5">
                            <label className="flex justify-between items-end text-sm text-slate-700">
                                <span className="font-medium text-xs md:text-sm">横向拼豆数量:</span>
                                <span className="font-bold text-indigo-600 text-sm">{beadWidth} 颗</span>
                            </label>
                            <input type="range" min="10" max="150" step="1" value={beadWidth} onChange={(e) => setBeadWidth(parseInt(e.target.value))} className="w-full h-1.5 md:h-2 bg-indigo-50 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                        </div>

                        <div>
                            <label className="text-xs md:text-sm font-bold text-slate-700 flex items-center mb-2">
                                <Palette className="w-4 h-4 mr-1.5 text-indigo-500" /> 艺术风格 (自动量化去噪)
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                <button onClick={() => handlePresetClick('realistic')} className={`py-1.5 md:py-2 text-[10px] md:text-xs rounded-lg font-bold transition-all ${activePreset === 'realistic' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-indigo-300'}`}>写实渐变</button>
                                <button onClick={() => handlePresetClick('cartoon')} className={`py-1.5 md:py-2 text-[10px] md:text-xs rounded-lg font-bold transition-all ${activePreset === 'cartoon' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-indigo-300'}`}>卡通动漫</button>
                                <button onClick={() => handlePresetClick('minimal')} className={`py-1.5 md:py-2 text-[10px] md:text-xs rounded-lg font-bold transition-all ${activePreset === 'minimal' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-50 border border-slate-200 text-slate-600 hover:border-indigo-300'}`}>极简色块</button>
                            </div>
                            {activePreset === 'custom' ? <p className="text-[10px] text-amber-500 mt-1.5 font-medium text-center">当前使用了自定义高级控制参数</p> : <p className="text-[10px] text-slate-400 mt-1.5 leading-snug">推荐【卡通动漫】，系统将自动为你过滤杂色并归纳核心色盘。</p>}
                        </div>

                        <div className="bg-indigo-50/40 p-3 rounded-xl border border-indigo-100">
                            <button onClick={() => setIsAdvancedOpen(!isAdvancedOpen)} className="w-full flex justify-between items-center group">
                                <span className="text-xs md:text-sm font-bold text-slate-700 flex items-center"><SlidersHorizontal className="w-3.5 h-3.5 mr-1.5 text-indigo-500" /> 极客控制台</span>
                                {isAdvancedOpen ? <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-indigo-500" /> : <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-indigo-500" />}
                            </button>

                            {isAdvancedOpen && (
                                <div className="mt-4 space-y-4 animate-in slide-in-from-top-2 fade-in duration-200">
                                    <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                        <div className="flex justify-between items-center text-xs">
                                            <span className="text-slate-700 font-bold" title="提取出全图最具代表性的颜色，数字越小画面越平涂，越高越写实">全局色板上限 (智能聚类)</span>
                                            <span className="font-bold text-indigo-600 bg-white px-1.5 py-0.5 rounded shadow-sm border border-indigo-100">{colorLimit === 0 ? '不限制' : `${colorLimit} 色`}</span>
                                        </div>
                                        <input type="range" min="5" max="100" step="1" value={colorLimit} onChange={(e) => setColorLimit(parseInt(e.target.value))} className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500 my-1" />
                                    </div>

                                    <div className="space-y-3">
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-slate-600 font-medium" title="提高对比度可以保护线条和高光不被灰度吃掉">原图对比度 (让画面更通透)</span>
                                                <span className="font-bold text-indigo-600 bg-white px-1.5 py-0.5 rounded shadow-sm border border-indigo-100">{Math.round(generatorHook.contrast * 100)}%</span>
                                            </div>
                                            <input type="range" min="1" max="2" step="0.1" value={generatorHook.contrast} onChange={(e) => generatorHook.setContrast(parseFloat(e.target.value))} className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-slate-600 font-medium" title="提高饱和度让颜色更通透不发灰">原图饱和度 (动漫色彩起飞)</span>
                                                <span className="font-bold text-indigo-600 bg-white px-1.5 py-0.5 rounded shadow-sm border border-indigo-100">{Math.round(generatorHook.saturation * 100)}%</span>
                                            </div>
                                            <input type="range" min="1" max="2" step="0.1" value={generatorHook.saturation} onChange={(e) => generatorHook.setSaturation(parseFloat(e.target.value))} className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                                        </div>

                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-slate-600 font-medium" title="正数会让算法寻找更亮的豆子，负数会寻找更暗的豆子">全局亮度匹配 (更换明暗色号)</span>
                                                <span className="font-bold text-indigo-600 bg-white px-1.5 py-0.5 rounded shadow-sm border border-indigo-100">{generatorHook.brightnessOffset > 0 ? '+' : ''}{generatorHook.brightnessOffset}</span>
                                            </div>
                                            <input type="range" min="-20" max="20" step="1" value={generatorHook.brightnessOffset} onChange={(e) => generatorHook.setBrightnessOffset(parseInt(e.target.value))} className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                                        </div>

                                        {generatorHook.ditherMode === 'none' && (
                                            <div className="space-y-1.5 bg-indigo-50 p-2.5 rounded-lg border border-indigo-100">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="text-indigo-800 font-bold" title="只要网格内的黑线像素占比超过此值，这颗拼豆强制变黑。越小越容易保留细线，越大线条越容易断裂。">智能线稿保护阈值 (防断线)</span>
                                                    <span className="font-bold text-indigo-600 bg-white px-1.5 py-0.5 rounded shadow-sm border border-indigo-200">{generatorHook.lineThreshold}%</span>
                                                </div>
                                                <input type="range" min="1" max="50" step="1" value={generatorHook.lineThreshold} onChange={(e) => generatorHook.setLineThreshold(parseInt(e.target.value))} className="w-full h-1 bg-indigo-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 my-1" />
                                                <p className="text-[10px] text-indigo-600/80 leading-snug mt-1">
                                                    <b>专治细线断裂。</b>拉得越低，越容易保住头发尖等极细线稿（推荐10%~20%）。
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1.5 pt-2 border-t border-indigo-100/60">
                                        <label className="text-[10px] md:text-xs font-medium text-slate-600">渲染过渡方式</label>
                                        <div className="flex bg-white rounded-md p-1 border border-slate-200 shadow-sm">
                                            <button onClick={() => setDitherMode('none')} className={`flex-1 text-[10px] py-1 rounded transition-colors ${ditherMode === 'none' ? 'bg-indigo-100 text-indigo-700 shadow-sm font-bold' : 'text-slate-500 hover:bg-slate-50'}`}>众数硬边缘</button>
                                            <button onClick={() => setDitherMode('atkinson')} className={`flex-1 text-[10px] py-1 rounded transition-colors ${ditherMode === 'atkinson' ? 'bg-indigo-100 text-indigo-700 shadow-sm font-bold' : 'text-slate-500 hover:bg-slate-50'}`}>均值柔和过渡 (写实)</button>
                                        </div>
                                    </div>

                                    <div className="pt-2 border-t border-indigo-100/60">
                                        <div className="flex justify-between items-center">
                                            <label className="text-xs font-medium text-slate-700">自动去除边缘纯色背景</label>
                                            <button onClick={() => setAutoRemoveBg(!autoRemoveBg)} className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${autoRemoveBg ? 'bg-indigo-500' : 'bg-slate-300'}`}><span className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white transition-transform ${autoRemoveBg ? 'translate-x-4' : 'translate-x-0.5'}`} /></button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="space-y-2.5 px-1 pt-2">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs md:text-sm text-slate-700 leading-snug">显示辅助网格:</label>
                                <button onClick={() => setShowGrid(!showGrid)} className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${showGrid ? 'bg-indigo-600' : 'bg-slate-300'}`}><span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${showGrid ? 'translate-x-5' : 'translate-x-1'}`} /></button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs md:text-sm text-slate-700 leading-snug">显示拼豆色号:</label>
                                <button onClick={() => setShowBeadId(!showBeadId)} className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${showBeadId ? 'bg-indigo-600' : 'bg-slate-300'}`}><span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${showBeadId ? 'translate-x-5' : 'translate-x-1'}`} /></button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs md:text-sm text-slate-700 leading-snug">下载图片加水印:</label>
                                <button onClick={() => setAddWatermark(!addWatermark)} className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${addWatermark ? 'bg-indigo-600' : 'bg-slate-300'}`}><span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${addWatermark ? 'translate-x-5' : 'translate-x-1'}`} /></button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. 缺货色号处理 */}
                <div className="pt-4 border-t border-slate-200">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center mb-3">
                        <RefreshCw className="w-4 h-4 mr-1.5 text-indigo-500" />
                        3. 缺货色号处理
                    </h3>

                    <div className="flex bg-slate-100 rounded-lg p-1 border border-slate-200 shadow-inner mb-3">
                        <button onClick={() => setColorReplaceMode('filter')} className={`flex-1 text-[10px] md:text-xs py-1.5 rounded-md font-bold transition-colors ${colorReplaceMode === 'filter' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-indigo-600'}`}>智能过滤剔除</button>
                        <button onClick={() => setColorReplaceMode('manual')} className={`flex-1 text-[10px] md:text-xs py-1.5 rounded-md font-bold transition-colors ${colorReplaceMode === 'manual' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-indigo-600'}`}>等位手动替换</button>
                    </div>

                    <div className="space-y-3">
                        {/* 模式一：智能全局过滤 */}
                        {colorReplaceMode === 'filter' && (
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col gap-2 animate-in slide-in-from-right-2 fade-in duration-200">
                                <span className="text-[10px] md:text-xs text-slate-500 leading-snug">将选中的色号彻底剔除，AI会自动使用相近色重新计算并渲染整个图案。</span>
                                <button
                                    onClick={() => openColorPicker('exclude')}
                                    className="mt-1 w-full bg-white border border-slate-300 text-indigo-600 font-bold py-2 md:py-2.5 rounded-lg shadow-sm hover:border-indigo-400 hover:bg-indigo-50 transition-colors text-xs md:text-sm flex justify-center items-center"
                                >
                                    {excludedColors.length > 0 ? (
                                        <>已过滤 <span className="bg-indigo-100 text-indigo-700 px-1.5 rounded mx-1">{excludedColors.length}</span> 色 (点击修改)</>
                                    ) : '+ 选择要过滤的缺货色号'}
                                </button>
                                {excludedColors.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {excludedColors.map(id => {
                                            const c = MARD_PALETTE.find(color => color.id === id);
                                            return (
                                                <span key={id} className="flex items-center gap-1 bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600 shadow-sm">
                                                    <span className="w-2.5 h-2.5 rounded-full border border-slate-200/50 shrink-0" style={{ backgroundColor: c ? `rgb(${c.rgb.join(',')})` : '#ccc' }}></span>
                                                    {id}
                                                    <button onClick={() => setExcludedColors(excludedColors.filter(x => x !== id))} className="text-slate-400 hover:text-red-500 ml-0.5"><X className="w-3 h-3" /></button>
                                                </span>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 模式二：手动指定替换 */}
                        {colorReplaceMode === 'manual' && (
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col gap-2.5 animate-in slide-in-from-left-2 fade-in duration-200">
                                <span className="text-[10px] md:text-xs text-slate-500 leading-snug">无视颜色相近度，强制将当前图纸中某个特定色号全部替换为另一色号。</span>
                                <div className="flex flex-col gap-1.5 mt-1">
                                    <button onClick={() => openColorPicker('from', (id) => setReplaceFromId(id))} className="w-full flex justify-between items-center border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs md:text-sm hover:border-indigo-400 transition-colors shadow-sm">
                                        <span className="text-slate-500">将原色号:</span>
                                        {replaceFromId ? (
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-3.5 h-3.5 rounded shadow-inner border border-slate-200" style={{ backgroundColor: `rgb(${MARD_PALETTE.find(c => c.id === replaceFromId)?.rgb.join(',')})` }}></span>
                                                <span className="font-bold text-slate-800">{replaceFromId}</span>
                                            </div>
                                        ) : <span className="text-indigo-500 font-medium">点击选择...</span>}
                                    </button>

                                    <div className="flex justify-center -my-1 relative z-10"><ArrowRight className="w-4 h-4 text-slate-400 bg-slate-50 rounded-full" /></div>

                                    <button onClick={() => openColorPicker('to', (id) => setReplaceToId(id))} className="w-full flex justify-between items-center border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs md:text-sm hover:border-indigo-400 transition-colors shadow-sm">
                                        <span className="text-slate-500">替换为新色号:</span>
                                        {replaceToId ? (
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-3.5 h-3.5 rounded shadow-inner border border-slate-200" style={{ backgroundColor: `rgb(${MARD_PALETTE.find(c => c.id === replaceToId)?.rgb.join(',')})` }}></span>
                                                <span className="font-bold text-slate-800">{replaceToId}</span>
                                            </div>
                                        ) : <span className="text-indigo-500 font-medium">点击选择...</span>}
                                    </button>
                                </div>

                                <button
                                    onClick={() => applyGlobalColorReplace(replaceFromId, replaceToId, window.alert)}
                                    disabled={!patternGrid || !replaceFromId || !replaceToId}
                                    className="mt-1 w-full py-2 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 border border-indigo-200 rounded-lg text-xs md:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                                >
                                    执行等位替换
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* 4. 下载保存 */}
                <div className="pt-4 border-t border-slate-200">
                    <button onClick={handleExportClick} disabled={!imageSrc || isProcessing} className="w-full flex items-center justify-center py-2.5 md:py-3 px-3 rounded-xl bg-indigo-50 text-indigo-700 text-sm md:text-base font-bold border border-indigo-200 hover:bg-indigo-100 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                        <Download className="w-4 h-4 md:w-5 md:h-5 mr-1.5" />
                        下载高清图纸
                    </button>
                </div>

                {/* 5. 颜色用量统计列表 */}
                {imageSrc && (
                    <div className="bg-slate-50 p-3 rounded-xl text-xs md:text-sm border border-slate-200 flex flex-col max-h-[250px] md:max-h-[300px]">
                        <div className="pb-2.5 flex-shrink-0 border-b border-slate-200 mb-2">
                            <strong className="flex items-center text-slate-800 mb-1">
                                <Grid3X3 className="w-4 h-4 mr-1.5 text-indigo-500" /> 预计总用豆：<span className="text-indigo-600 ml-1">{beadStats.total}</span> 颗
                            </strong>
                            <span className="text-slate-500 text-[10px] ml-5">成品尺寸: 宽 {beadStats.width} × 高 {beadStats.height} 颗</span>
                        </div>
                        {colorStats.length > 0 && (
                            <div className="flex-1 overflow-hidden flex flex-col">
                                <strong className="flex items-center text-slate-800 mb-2 flex-shrink-0 text-xs">
                                    <Palette className="w-3.5 h-3.5 mr-1.5 text-indigo-500" /> 各色号用量明细
                                </strong>
                                <div className="overflow-y-auto space-y-1.5 pr-1 scrollbar-thin scrollbar-thumb-slate-300">
                                    {colorStats.map((color) => (
                                        <div key={color.id} className="flex items-center justify-between text-[10px] md:text-xs bg-white p-1.5 md:p-2 rounded-lg border border-slate-100 shadow-sm">
                                            <div className="flex items-center">
                                                <span className="w-4 h-4 rounded-full mr-2 shadow-inner border border-slate-200" style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }} />
                                                <span className="text-slate-700 font-bold">{color.id}</span>
                                            </div>
                                            <span className="font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">{color.count}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* --- 右侧工作区 (画板画布) --- */}
            <div className="lg:col-span-3 bg-white p-3 md:p-5 rounded-xl md:rounded-2xl shadow-sm border border-slate-200 min-h-[400px] md:min-h-[500px] flex flex-col relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-400 to-indigo-500"></div>

                <div className="flex flex-col mb-3 md:mb-4 shrink-0 gap-2 relative">

                    <div className="flex items-center justify-between w-full">
                        <h2 className="text-base md:text-lg font-bold text-slate-800 flex items-center shrink-0">
                            <ImageIcon className="w-4 h-4 md:w-5 md:h-5 mr-1.5 md:mr-2 text-indigo-500" />
                            图纸实时预览区
                        </h2>

                        {patternGrid && (
                            <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
                                <button
                                    onClick={toggleMirror}
                                    className="flex items-center justify-center bg-white text-slate-600 border border-slate-300 text-xs md:text-sm font-bold px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg md:rounded-xl shadow-sm hover:bg-slate-50 transition-all"
                                >
                                    <FlipHorizontal className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1" /> 镜像
                                </button>

                                <button
                                    onClick={() => {
                                        generatorHook.setEditGrid(patternGrid.map(row => [...row]));
                                        generatorHook.setEditHistory([patternGrid.map(row => [...row])]);
                                        generatorHook.setEditHistoryIndex(0);
                                        generatorHook.triggerZoomReset();
                                        setIsSuperEditMode(true);
                                    }}
                                    className="flex items-center justify-center bg-indigo-600 text-white text-xs md:text-sm font-bold px-3 md:px-4 py-1.5 md:py-2 rounded-lg md:rounded-xl shadow-md hover:bg-indigo-700 hover:-translate-y-0.5 transition-all"
                                >
                                    <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1" /> 精细编辑
                                </button>
                            </div>
                        )}
                    </div>

                    {patternGrid && (
                        <div className="bg-amber-50/80 border border-amber-100 px-2.5 py-1.5 rounded-lg w-fit flex items-center mt-0.5">
                            <span className="text-[10px] md:text-xs text-amber-600 font-medium flex items-center">
                                <span className="mr-1">💡</span> 提示：拼豆熨烫后成品会反向，可提前在此“镜像”翻转图纸
                            </span>
                        </div>
                    )}
                </div>

                <div
                    ref={scrollContainerRef}
                    className={`flex-1 relative min-h-0 bg-slate-100 border-2 border-slate-200 rounded-xl overflow-auto shadow-inner`}
                >
                    {!imageSrc ? (
                        <div className="text-center text-slate-400 w-full flex flex-col items-center justify-center h-full p-4 absolute inset-0">
                            <div className="bg-white p-4 rounded-2xl shadow-sm mb-3"><Sparkles className="w-10 h-10 text-indigo-300" /></div>
                            <p className="text-sm font-medium">请先在左侧上传照片</p>
                        </div>
                    ) : (
                        <div className="min-w-full min-h-full flex items-center justify-center p-4 md:p-8">
                            <div className="relative bg-white rounded-lg shadow-xl ring-1 ring-slate-900/5 transition-all duration-200 ease-out mx-auto max-w-full max-h-full">
                                {isProcessing && (
                                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center z-10 rounded-lg">
                                        <div className="animate-spin rounded-full h-8 w-8 border-4 border-slate-200 border-t-indigo-600 mb-3"></div>
                                        <span className="font-bold text-indigo-700 text-sm">AI算法处理中...</span>
                                    </div>
                                )}
                                <canvas
                                    ref={canvasRef}
                                    className="block rounded-lg select-none"
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {isSuperEditMode && (
                <SuperBoard
                    generatorHook={generatorHook}
                    onClose={() => setIsSuperEditMode(false)}
                    onSave={() => {
                        generatorHook.setPatternGrid(generatorHook.editGrid.map(row => [...row]));
                        generatorHook.setHistory(prev => {
                            const newHistory = [...prev, generatorHook.editGrid.map(row => [...row])];
                            if (newHistory.length > 30) newHistory.shift();
                            return newHistory;
                        });
                    }}
                    openColorPicker={openColorPicker}
                />
            )}
        </div>
    );
};

export default GeneratorTab;