import React, { useRef, useEffect, useState, useCallback } from 'react';
// 🚀 新增引入 Eye, EyeOff, Pipette 图标
import { Pencil, Eraser, PaintBucket, Undo, Redo, Save, Palette, Wand2, Focus, Hand, Eye, EyeOff, Pipette } from 'lucide-react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { MARD_PALETTE } from '../../constants/colors';
import { drawCheckerboard } from '../../utils/canvasUtils';
// 🚀 新增引入高级色彩对比工具，用于底图吸色匹配
import { rgbToLab, colorDistanceLab, PALETTE_WITH_LAB } from '../../utils/colorUtils';

const SuperBoard = ({ generatorHook, onClose, onSave, openColorPicker }) => {
    const { imageSrc, editGrid, setEditGrid, editHistoryIndex, editHistory, pushEditHistory, undoEdit, redoEdit, fillEditArea, applyStroke, zoomResetTrigger, triggerZoomReset } = generatorHook;

    const [activeTool, setActiveTool] = useState('pen');
    const [activeColorId, setActiveColorId] = useState('H7');
    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);

    const canvasRef = useRef(null);
    const scrollRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentActionGridRef = useRef(null);

    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    const { zoomValue, setZoomValue, isPinching, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

    // === 🚀 核心重构：引入离屏渲染架构，防止橡皮擦破坏底图 ===
    const layerGridRef = useRef(document.createElement('canvas'));
    const layerTraceRef = useRef(document.createElement('canvas'));
    const layerBeadRef = useRef(document.createElement('canvas'));

    // === 🚀 新增：底图拓印状态与对象 ===
    const [showTrace, setShowTrace] = useState(true);
    const [traceImgObj, setTraceImgObj] = useState(null);

    useEffect(() => {
        const cleanup = attachZoomGestures(scrollRef.current, canvasRef);
        return () => { if (cleanup) cleanup(); };
    }, [attachZoomGestures]);

    useEffect(() => {
        setTimeout(() => setZoomValue('fit'), 50);
    }, [setZoomValue]);

    useEffect(() => {
        if (zoomResetTrigger > 0) setZoomValue('fit');
    }, [zoomResetTrigger, setZoomValue]);

    // 初始化加载底图对象
    useEffect(() => {
        if (imageSrc) {
            const img = new Image();
            img.onload = () => setTraceImgObj(img);
            img.src = imageSrc;
        } else {
            setTraceImgObj(null);
        }
    }, [imageSrc]);

    const beadHeight = editGrid?.length || 0;
    const beadWidth = editGrid?.[0]?.length || 0;

    // 1. 初始化尺寸并渲染静态网格层 (极少变化)
    useEffect(() => {
        if (beadHeight === 0 || beadWidth === 0) return;
        const cellSize = 16; const axisOffset = 20;
        const gridW = beadWidth * cellSize; const gridH = beadHeight * cellSize;
        const canvasW = gridW + axisOffset + 20; const canvasH = axisOffset + gridH + 20;

        setCanvasPhysicalSize({ w: canvasW, h: canvasH });
        
        if (canvasRef.current) {
            canvasRef.current.width = canvasW; canvasRef.current.height = canvasH;
        }

        [layerGridRef.current, layerTraceRef.current, layerBeadRef.current].forEach(canvas => {
            canvas.width = canvasW; canvas.height = canvasH;
        });

        // 绘制网格背景
        const ctx = layerGridRef.current.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvasW, canvasH);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        ctx.font = '9px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let x = 0; x <= beadWidth; x++) {
            const px = axisOffset + x * cellSize;
            ctx.beginPath(); ctx.moveTo(px + 0.5, axisOffset + 0.5); ctx.lineTo(px + 0.5, axisOffset + gridH + 0.5);
            ctx.lineWidth = (x % 10 === 0) ? 2 : (x % 5 === 0 ? 1.5 : 1);
            ctx.strokeStyle = (x % 10 === 0) ? 'rgba(79, 70, 229, 0.9)' : ((x % 5 === 0) ? 'rgba(79, 70, 229, 0.8)' : 'rgba(0,0,0,0.25)');
            ctx.stroke();
            if (x < beadWidth) { ctx.fillStyle = '#666666'; ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 8); }
        }
        for (let y = 0; y <= beadHeight; y++) {
            const py = axisOffset + y * cellSize;
            ctx.beginPath(); ctx.moveTo(axisOffset + 0.5, py + 0.5); ctx.lineTo(axisOffset + gridW + 0.5, py + 0.5);
            ctx.lineWidth = (y % 10 === 0) ? 2 : (y % 5 === 0 ? 1.5 : 1);
            ctx.strokeStyle = (y % 10 === 0) ? 'rgba(79, 70, 229, 0.9)' : ((y % 5 === 0) ? 'rgba(79, 70, 229, 0.8)' : 'rgba(0,0,0,0.25)');
            ctx.stroke();
            if (y < beadHeight) { ctx.fillStyle = '#666666'; ctx.fillText(y + 1, axisOffset - 12, py + cellSize / 2); }
        }
    }, [beadHeight, beadWidth]);

    // 2. 渲染底图拓印层
    useEffect(() => {
        if (beadHeight === 0 || beadWidth === 0) return;
        const canvas = layerTraceRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (traceImgObj && showTrace) {
            ctx.save();
            ctx.globalAlpha = 0.45; // 底图透明度
            const cellSize = 16; const axisOffset = 20;
            const gridW = beadWidth * cellSize; const gridH = beadHeight * cellSize;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;

            let drawW, drawH, drawX, drawY;
            if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
            else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }
            
            ctx.drawImage(traceImgObj, drawX, drawY, drawW, drawH);
            ctx.restore();
        }
    }, [beadHeight, beadWidth, traceImgObj, showTrace]);

    // 3. 渲染拼豆层 (全量更新)
    const redrawBeads = useCallback(() => {
        if (!editGrid || editGrid.length === 0) return;
        const ctx = layerBeadRef.current.getContext('2d');
        ctx.clearRect(0, 0, layerBeadRef.current.width, layerBeadRef.current.height);

        const cellSize = 16, axisOffset = 20;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 8px Arial';

        for (let y = 0; y < beadHeight; y++) {
            for (let x = 0; x < beadWidth; x++) {
                const color = editGrid[y]?.[x];
                if (!color) continue;
                const px = axisOffset + x * cellSize;
                const py = axisOffset + y * cellSize;
                ctx.fillStyle = `rgb(${color.rgb.join(',')})`; ctx.fillRect(px, py, cellSize, cellSize);
                const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
                ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                ctx.fillText(color.id, px + cellSize / 2, py + cellSize / 2);
            }
        }
    }, [editGrid, beadHeight, beadWidth]);

    useEffect(() => { redrawBeads(); }, [redrawBeads]);

    // 4. 终极合成：将三个离屏图层压扁渲染到主屏幕
    const composeMainCanvas = useCallback(() => {
        if (!canvasRef.current) return;
        if (canvasRef.current.width !== layerGridRef.current.width || canvasRef.current.height !== layerGridRef.current.height) {
            canvasRef.current.width = layerGridRef.current.width;
            canvasRef.current.height = layerGridRef.current.height;
        }
        const ctx = canvasRef.current.getContext('2d', { alpha: false });
        ctx.drawImage(layerGridRef.current, 0, 0);
        ctx.drawImage(layerTraceRef.current, 0, 0);
        ctx.drawImage(layerBeadRef.current, 0, 0);
    }, []);

    useEffect(() => { composeMainCanvas(); }, [beadHeight, beadWidth, showTrace, traceImgObj, editGrid, composeMainCanvas, canvasPhysicalSize]);

    // ==========================================
    // 绘画逻辑：局部更新离屏缓冲，再合成
    // ==========================================
    const drawCellOnCanvas = (gx, gy, colorObj) => {
        const beadCtx = layerBeadRef.current.getContext('2d');
        const cellSize = 16, axisOffset = 20;
        const px = axisOffset + gx * cellSize, py = axisOffset + gy * cellSize;

        // 仅在拼豆层擦除旧颜色，底图与网格丝毫不受影响
        beadCtx.clearRect(px, py, cellSize, cellSize);

        if (colorObj) {
            beadCtx.fillStyle = `rgb(${colorObj.rgb.join(',')})`; beadCtx.fillRect(px, py, cellSize, cellSize);
            const luma = 0.299 * colorObj.rgb[0] + 0.587 * colorObj.rgb[1] + 0.114 * colorObj.rgb[2];
            beadCtx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
            beadCtx.font = 'bold 8px Arial'; beadCtx.textAlign = 'center'; beadCtx.textBaseline = 'middle';
            beadCtx.fillText(colorObj.id, px + cellSize / 2, py + cellSize / 2);
        }
        composeMainCanvas();
    };

    const getGridCoordsFromEvent = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        let clientX = e.clientX, clientY = e.clientY;
        if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; clientY = e.touches[0].clientY; }
        let scaleX = zoomValue === 'fit' ? canvas.width / rect.width : 1 / zoomValue;
        let scaleY = zoomValue === 'fit' ? canvas.height / rect.height : 1 / zoomValue;
        const x = (clientX - rect.left) * scaleX, y = (clientY - rect.top) * scaleY;
        const axisOffset = 20, cellSize = 16;
        if (x < axisOffset || y < axisOffset) return null;
        return { gx: Math.floor((x - axisOffset) / cellSize), gy: Math.floor((y - axisOffset) / cellSize) };
    };

    const handlePointerDown = (e) => {
        if (activeTool === 'move' || !editGrid || editGrid.length === 0) return;
        if (!e.isPrimary) return;
        if (e.cancelable) e.preventDefault();
        try { e.target.setPointerCapture(e.pointerId); } catch (err) { }

        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;

        if (gy >= 0 && gy < beadHeight && gx >= 0 && gx < beadWidth) {
            
            // === 🚀 核心重构：超级吸色笔逻辑 ===
            if (activeTool === 'picker') {
                // 1. 如果该位置有拼豆，直接吸取拼豆颜色
                if (editGrid[gy][gx]) {
                    setActiveColorId(editGrid[gy][gx].id);
                    setActiveTool('pen'); 
                    return;
                }
                // 2. 如果该位置是空的且开启了底图，智能吸取并匹配底图颜色
                if (traceImgObj && showTrace) {
                    const cellSize = 16; const axisOffset = 20;
                    const gridW = beadWidth * cellSize, gridH = beadHeight * cellSize;
                    const imgRatio = traceImgObj.width / traceImgObj.height, gridRatio = gridW / gridH;
                    let drawW, drawH, drawX, drawY;
                    if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; }
                    else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }

                    const px = axisOffset + gx * cellSize + cellSize / 2, py = axisOffset + gy * cellSize + cellSize / 2;
                    const relX = px - drawX, relY = py - drawY;
                    
                    if (relX >= 0 && relX <= drawW && relY >= 0 && relY <= drawH) {
                        const scaleX = traceImgObj.width / drawW, scaleY = traceImgObj.height / drawH;
                        const imgX = Math.floor(relX * scaleX), imgY = Math.floor(relY * scaleY);
                        
                        // 利用微型离屏 Canvas 精准采集底图单像素颜色
                        const tempCanvas = document.createElement('canvas'); tempCanvas.width = 1; tempCanvas.height = 1;
                        const ctx = tempCanvas.getContext('2d'); ctx.drawImage(traceImgObj, imgX, imgY, 1, 1, 0, 0, 1, 1);
                        const data = ctx.getImageData(0, 0, 1, 1).data;
                        
                        if (data[3] > 20) {
                            const currentLab = rgbToLab([data[0], data[1], data[2]]);
                            let minDistance = Infinity; let closestColor = PALETTE_WITH_LAB[0];
                            for (let color of PALETTE_WITH_LAB) {
                                const dist = colorDistanceLab(currentLab, color.lab);
                                if (dist < minDistance) { minDistance = dist; closestColor = color; }
                            }
                            setActiveColorId(closestColor.id); 
                            setActiveTool('pen'); 
                            return;
                        }
                    }
                }
                setActiveTool('pen'); 
                return;
            }

            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            if (activeTool === 'fill') { fillEditArea(gx, gy, targetColorObj); return; }

            isDrawingRef.current = true;
            currentActionGridRef.current = editGrid.map(row => [...row]);

            if (currentActionGridRef.current[gy][gx]?.id !== targetColorObj?.id) {
                currentActionGridRef.current[gy][gx] = targetColorObj;
                drawCellOnCanvas(gx, gy, targetColorObj);
            }
        }
    };

    const handlePointerMove = (e) => {
        if (!isDrawingRef.current || activeTool === 'move' || activeTool === 'fill' || activeTool === 'picker' || !currentActionGridRef.current) return;
        if (!e.isPrimary) return;
        if (e.cancelable) e.preventDefault();

        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;

        if (gy >= 0 && gy < beadHeight && gx >= 0 && gx < beadWidth) {
            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            if (currentActionGridRef.current[gy][gx]?.id !== targetColorObj?.id) {
                currentActionGridRef.current[gy][gx] = targetColorObj;
                drawCellOnCanvas(gx, gy, targetColorObj);
            }
        }
    };

    const handlePointerUp = (e) => {
        if (!isDrawingRef.current) return;
        try { e.target.releasePointerCapture(e.pointerId); } catch (err) { }
        isDrawingRef.current = false;

        if (currentActionGridRef.current) {
            const finalGrid = currentActionGridRef.current;
            setEditGrid([...finalGrid]);
            pushEditHistory(finalGrid);
        }
        currentActionGridRef.current = null;
    };

    const canUndo = editHistoryIndex > 0;
    const canRedo = editHistoryIndex < editHistory.length - 1;

    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        return (
            <button
                onClick={handleClick}
                className={`p-1.5 min-w-[44px] rounded-xl transition-all flex flex-col items-center justify-center shrink-0 ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600'}`}
                title={title}
            >
                <Icon className="w-4 h-4 mb-1" />
                <span className="text-[9px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        <div className="fixed inset-0 z-[2000] bg-slate-900/90 flex flex-col animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row items-center justify-between bg-white border-b border-slate-200 shrink-0 shadow-sm z-10 w-full overflow-hidden">

                {/* 上排/左侧：操作工具栏 */}
                <div className="flex gap-1.5 md:gap-2 p-2 px-3 overflow-x-auto scrollbar-none items-center w-full md:w-auto border-b border-slate-100 md:border-none shrink-0">
                    <ToolButton id="move" icon={Hand} title="抓手 (平移画布)" label="抓手" />
                    {/* 🚀 新增吸色笔工具 */}
                    <ToolButton id="picker" icon={Pipette} title="吸取网格或底图颜色" label="吸色" />
                    <ToolButton id="pen" icon={Pencil} title="画笔" label="画笔" />
                    <ToolButton id="fill" icon={PaintBucket} title="油漆桶" label="填充" />
                    <ToolButton id="eraser" icon={Eraser} title="橡皮擦" label="橡皮" />
                    <div className="w-px h-6 bg-slate-200 mx-1 shrink-0 hidden md:block"></div>
                    {/* 🚀 新增底图开关按钮 */}
                    <ToolButton isToggle isActiveOverride={showTrace} onClickOverride={() => setShowTrace(!showTrace)} icon={showTrace ? Eye : EyeOff} title="显示/隐藏原图底图" label="底图" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="为画面一键生成包围描边" label="描边" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位视角并居中" label="复位" />
                </div>

                {/* 下排/右侧：色板、撤销、保存 */}
                <div className="flex justify-between md:justify-end items-center p-2 px-3 w-full md:w-auto bg-slate-50 md:bg-transparent shrink-0">

                    {/* 色板与撤销 */}
                    <div className="flex items-center gap-2 md:gap-3">
                        <button
                            onClick={() => openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'eraser' || activeTool === 'move') setActiveTool('pen'); })}
                            className="w-9 h-9 md:w-10 md:h-10 rounded-full border-4 border-slate-100 shadow-sm flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                            style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1' }}
                        >
                            {activeColorObj ? <span className="text-[10px] font-black mix-blend-difference text-white">{activeColorId}</span> : <Palette className="w-4 h-4 text-slate-400" />}
                        </button>

                        <div className="flex items-center gap-1">
                            <button onClick={undoEdit} disabled={!canUndo} className={`p-1.5 rounded-lg transition-all flex items-center justify-center shrink-0 ${canUndo ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-300'}`}>
                                <Undo className="w-5 h-5" />
                            </button>
                            <button onClick={redoEdit} disabled={!canRedo} className={`p-1.5 rounded-lg transition-all flex items-center justify-center shrink-0 ${canRedo ? 'text-slate-500 hover:bg-slate-200' : 'text-slate-300'}`}>
                                <Redo className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {/* 取消与保存 */}
                    <div className="flex items-center gap-2">
                        <button onClick={onClose} className="px-3 md:px-4 py-1.5 md:py-2 text-xs md:text-sm font-bold text-slate-500 hover:bg-slate-200 rounded-xl transition-colors shrink-0">取消</button>
                        <button onClick={() => { onSave(); onClose(); }} className="px-3 md:px-4 py-1.5 md:py-2 text-xs md:text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl shadow-md transition-colors flex items-center shrink-0">
                            <Save className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5" /> 保存
                        </button>
                    </div>
                </div>
            </div>

            {/* 画布主区域 */}
            <div className={`flex-1 overflow-auto bg-slate-100 relative ${zoomValue === 'fit' ? 'flex items-center justify-center p-4' : ''}`} ref={scrollRef}>
                <div className={`min-w-full min-h-full ${zoomValue === 'fit' ? 'flex items-center justify-center' : 'inline-block p-10 md:p-16'}`}>
                    <div
                        className={`relative bg-white shadow-2xl ring-1 ring-slate-900/5 origin-top-left mx-auto rounded-md ${zoomValue === 'fit' ? 'max-w-full max-h-full' : ''} ${!isPinching ? 'transition-transform duration-200 ease-out' : ''}`}
                        style={zoomValue !== 'fit' ? { width: `${canvasPhysicalSize.w}px`, height: `${canvasPhysicalSize.h}px`, transform: `scale(${zoomValue})`, transformOrigin: '0 0' } : {}}
                    >
                        <canvas
                            ref={canvasRef}
                            className={`block rounded-md select-none shadow-sm ${activeTool !== 'move' ? 'touch-none' : 'touch-auto'}`}
                            style={{
                                imageRendering: 'pixelated',
                                // 🚀 确保吸色笔显示十字光标
                                cursor: activeTool === 'move' ? 'grab' : (activeTool === 'picker' ? 'crosshair' : (activeTool === 'eraser' ? 'crosshair' : 'default')),
                                ...(zoomValue === 'fit' ? { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' } : { width: '100%', height: '100%' })
                            }}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SuperBoard;