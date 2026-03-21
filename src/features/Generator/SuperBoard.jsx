import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
// 引入新增的 Hand (抓手) 图标
import { Pencil, Eraser, PaintBucket, Undo, Redo, Save, X, Palette, Wand2, Focus, Hand } from 'lucide-react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { MARD_PALETTE } from '../../constants/colors';
import { drawCheckerboard } from '../../utils/canvasUtils';

const SuperBoard = ({ generatorHook, onClose, onSave, openColorPicker }) => {
    const { editGrid, setEditGrid, editHistoryIndex, editHistory, pushEditHistory, undoEdit, redoEdit, fillEditArea, applyStroke, zoomResetTrigger, triggerZoomReset } = generatorHook;

    // 默认工具依然是画笔
    const [activeTool, setActiveTool] = useState('pen');
    const [activeColorId, setActiveColorId] = useState('H7');
    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);
    
    const canvasRef = useRef(null);
    const scrollRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentActionGridRef = useRef(null);
    
    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    
    const { zoomValue, setZoomValue, isPinching, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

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

    const redrawFullCanvas = useCallback(() => {
        // ... 之前的重绘逻辑保持不变 ...
        if (!editGrid || editGrid.length === 0 || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const beadHeight = editGrid.length;
        const beadWidth = editGrid[0].length;

        const cellSize = 16; 
        const axisOffset = 20; 
        const gridW = beadWidth * cellSize; 
        const gridH = beadHeight * cellSize;
        
        const canvasW = gridW + axisOffset + 20;
        const canvasH = axisOffset + gridH + 20;

        canvas.width = canvasW; canvas.height = canvasH; 
        setCanvasPhysicalSize({ w: canvasW, h: canvasH });

        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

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

        ctx.font = '9px Arial';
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
    }, [editGrid]);

    useEffect(() => { redrawFullCanvas(); }, [redrawFullCanvas]);

    const drawCellOnCanvas = (gx, gy, colorObj) => {
        // ... 之前的代码不变 ...
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const cellSize = 16, axisOffset = 20;
        const px = axisOffset + gx * cellSize, py = axisOffset + gy * cellSize;
        
        drawCheckerboard(ctx, px, py, cellSize, cellSize);

        if (colorObj) {
            ctx.fillStyle = `rgb(${colorObj.rgb.join(',')})`; ctx.fillRect(px, py, cellSize, cellSize);
            const luma = 0.299 * colorObj.rgb[0] + 0.587 * colorObj.rgb[1] + 0.114 * colorObj.rgb[2];
            ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
            ctx.font = 'bold 8px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(colorObj.id, px + cellSize / 2, py + cellSize / 2);
        }

        const drawLine = (x1, y1, x2, y2, isMajor) => {
            ctx.beginPath(); ctx.moveTo(x1 + 0.5, y1 + 0.5); ctx.lineTo(x2 + 0.5, y2 + 0.5);
            ctx.lineWidth = isMajor === 10 ? 2 : (isMajor === 5 ? 1.5 : 1);
            ctx.strokeStyle = isMajor === 10 ? 'rgba(79, 70, 229, 0.9)' : (isMajor === 5 ? 'rgba(79, 70, 229, 0.8)' : 'rgba(0,0,0,0.25)');
            ctx.stroke();
        };
        drawLine(px, py, px + cellSize, py, gy % 10 === 0 ? 10 : (gy % 5 === 0 ? 5 : 1));
        drawLine(px, py + cellSize, px + cellSize, py + cellSize, (gy+1) % 10 === 0 ? 10 : ((gy+1) % 5 === 0 ? 5 : 1));
        drawLine(px, py, px, py + cellSize, gx % 10 === 0 ? 10 : (gx % 5 === 0 ? 5 : 1));
        drawLine(px + cellSize, py, px + cellSize, py + cellSize, (gx+1) % 10 === 0 ? 10 : ((gx+1) % 5 === 0 ? 5 : 1));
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
        // === 拦截抓手工具的下笔 ===
        if (activeTool === 'move' || !editGrid || editGrid.length === 0) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        try { e.target.setPointerCapture(e.pointerId); } catch(err){}
        
        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;

        const beadHeight = editGrid.length; const beadWidth = editGrid[0].length;
        if (gy >= 0 && gy < beadHeight && gx >= 0 && gx < beadWidth) {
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
        if (!isDrawingRef.current || activeTool === 'move' || activeTool === 'fill' || !currentActionGridRef.current) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        
        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;
        
        const beadHeight = editGrid.length; const beadWidth = editGrid[0].length;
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
        try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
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
            {/* === 核心重构：顶栏布局左右分离，解决手机端遮挡问题 === */}
            <div className="flex items-center justify-between bg-white border-b border-slate-200 shrink-0 shadow-sm z-10 w-full overflow-hidden">
                
                {/* 左半部分：所有工具，横向超出则可滑动 */}
                <div className="flex gap-1.5 md:gap-2 p-2 px-3 overflow-x-auto scrollbar-none items-center flex-1">
                    {/* 新增了抓手工具 */}
                    <ToolButton id="move" icon={Hand} title="抓手 (平移画布)" label="抓手" />
                    <ToolButton id="pen" icon={Pencil} title="画笔" label="画笔" />
                    <ToolButton id="fill" icon={PaintBucket} title="油漆桶" label="填充" />
                    <ToolButton id="eraser" icon={Eraser} title="橡皮擦" label="橡皮" />
                    
                    <div className="w-px h-6 bg-slate-200 mx-1 shrink-0"></div>
                    
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="为画面一键生成包围描边" label="描边" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位视角并居中" label="复位" />

                    <div className="w-px h-6 bg-slate-200 mx-1 shrink-0"></div>

                    <button onClick={undoEdit} disabled={!canUndo} className={`p-1.5 min-w-[44px] rounded-xl transition-all flex flex-col items-center justify-center shrink-0 ${canUndo ? 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600' : 'text-slate-300'}`}>
                        <Undo className="w-4 h-4 mb-1" />
                        <span className="text-[9px] font-medium leading-none">撤销</span>
                    </button>
                    <button onClick={redoEdit} disabled={!canRedo} className={`p-1.5 min-w-[44px] rounded-xl transition-all flex flex-col items-center justify-center shrink-0 ${canRedo ? 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600' : 'text-slate-300'}`}>
                        <Redo className="w-4 h-4 mb-1" />
                        <span className="text-[9px] font-medium leading-none">重做</span>
                    </button>

                    <div className="w-px h-6 bg-slate-200 mx-1 shrink-0"></div>

                    <button 
                        onClick={() => openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'eraser' || activeTool === 'move') setActiveTool('pen'); })}
                        className="w-10 h-10 rounded-full border-4 border-slate-100 shadow-sm flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                        style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1' }}
                    >
                        {activeColorObj ? <span className="text-[10px] font-black mix-blend-difference text-white">{activeColorId}</span> : <Palette className="w-4 h-4 text-slate-400" />}
                    </button>
                </div>

                {/* 右半部分：保存取消按钮，绝对固定不被挤走 */}
                <div className="flex items-center gap-1.5 md:gap-2 p-2 pl-3 border-l border-slate-200 bg-slate-50 shrink-0 shadow-[-4px_0_10px_rgba(0,0,0,0.02)]">
                    <button onClick={onClose} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold text-slate-500 hover:bg-slate-200 rounded-xl transition-colors shrink-0">取消</button>
                    <button onClick={() => { onSave(); onClose(); }} className="px-3 md:px-4 py-2 text-xs md:text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl shadow-md transition-colors flex items-center shrink-0">
                        <Save className="w-4 h-4 mr-1.5 hidden md:block"/> 保存
                    </button>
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
                            // === 自动切换触摸行为：抓手模式下恢复 touch-auto 允许顺滑拖拽 ===
                            className={`block rounded-md select-none shadow-sm ${activeTool !== 'move' ? 'touch-none' : 'touch-auto'}`} 
                            style={{ 
                                imageRendering: 'pixelated', 
                                cursor: activeTool === 'move' ? 'grab' : (activeTool === 'eraser' ? 'crosshair' : 'default'), 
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