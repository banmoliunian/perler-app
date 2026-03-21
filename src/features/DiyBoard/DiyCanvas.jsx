import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { drawCheckerboard } from '../../utils/canvasUtils';
import { MARD_PALETTE } from '../../constants/colors';

const DiyCanvas = ({ 
    diyHook, 
    activeTool, 
    activeColorId, 
    showGrid = true, 
    showBeadId = true 
}) => {
    const { 
        boardSize, grid, setGrid, pushHistory, fillArea, 
        traceImage, traceOpacity 
    } = diyHook;

    const canvasRef = useRef(null);
    const scrollRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentActionGridRef = useRef(null);
    
    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    const [traceImgObj, setTraceImgObj] = useState(null);

    // 引入双指缩放 Hook
    const { zoomValue, setZoomValue, isPinching, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

    // 绑定缩放手势
    useEffect(() => {
        const cleanup = attachZoomGestures(scrollRef.current, canvasRef);
        return () => { if (cleanup) cleanup(); };
    }, [attachZoomGestures]);

    // 加载拓印底图对象
    useEffect(() => {
        if (traceImage) {
            const img = new Image();
            img.onload = () => setTraceImgObj(img);
            img.src = traceImage;
        } else {
            setTraceImgObj(null);
        }
    }, [traceImage]);

    // ================= 核心全量重绘逻辑 =================
    const redrawFullCanvas = useCallback(() => {
        if (!grid || grid.length === 0 || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const beadHeight = boardSize.h;
        const beadWidth = boardSize.w;

        const cellSize = 24; 
        const axisOffset = 30;
        const gridW = beadWidth * cellSize; 
        const gridH = beadHeight * cellSize;
        
        const canvasW = Math.max(gridW + axisOffset + 40, 800);
        const canvasH = axisOffset + gridH + 40;

        canvas.width = canvasW; 
        canvas.height = canvasH; 
        setCanvasPhysicalSize({ w: canvasW, h: canvasH });

        // 1. 清空画布
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // 2. 绘制透明棋盘格底板
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        // 3. 绘制拓印底图 (居中等比缩放铺满)
        if (traceImgObj) {
            ctx.save();
            ctx.globalAlpha = traceOpacity;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;
            let drawW, drawH, drawX, drawY;

            if (imgRatio > gridRatio) {
                drawW = gridW;
                drawH = gridW / imgRatio;
                drawX = axisOffset;
                drawY = axisOffset + (gridH - drawH) / 2;
            } else {
                drawH = gridH;
                drawW = gridH * imgRatio;
                drawY = axisOffset;
                drawX = axisOffset + (gridW - drawW) / 2;
            }
            ctx.drawImage(traceImgObj, drawX, drawY, drawW, drawH);
            ctx.restore();
        }

        // 4. 绘制现有的像素点
        ctx.textAlign = 'center'; 
        ctx.textBaseline = 'middle'; 
        ctx.font = 'bold 11px Arial';
        
        for (let y = 0; y < beadHeight; y++) {
            for (let x = 0; x < beadWidth; x++) {
                const color = grid[y]?.[x];
                if (!color) continue;
                const px = axisOffset + x * cellSize;
                const py = axisOffset + y * cellSize;
                
                ctx.fillStyle = `rgb(${color.rgb.join(',')})`; 
                ctx.fillRect(px, py, cellSize, cellSize);
                
                if (showBeadId) {
                    const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
                    ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                    ctx.fillText(color.id, px + cellSize / 2, py + cellSize / 2);
                }
            }
        }

        // 5. 绘制网格线与坐标轴
        if (showGrid) {
            ctx.font = '10px Arial';
            for (let x = 0; x <= beadWidth; x++) {
                const px = axisOffset + x * cellSize;
                ctx.beginPath(); 
                ctx.moveTo(px + 0.5, axisOffset + 0.5); 
                ctx.lineTo(px + 0.5, axisOffset + gridH + 0.5);
                if (x % 10 === 0) {
                    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 2;
                } else if (x % 5 === 0) {
                    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)'; ctx.lineWidth = 1.5;
                } else {
                    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
                }
                ctx.stroke(); ctx.setLineDash([]);
                
                if (x < beadWidth) { 
                    ctx.fillStyle = '#666666'; 
                    ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10);
                }
            }
            
            for (let y = 0; y <= beadHeight; y++) {
                const py = axisOffset + y * cellSize;
                ctx.beginPath(); 
                ctx.moveTo(axisOffset + 0.5, py + 0.5); 
                ctx.lineTo(axisOffset + gridW + 0.5, py + 0.5);
                if (y % 10 === 0) {
                    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 2;
                } else if (y % 5 === 0) {
                    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)'; ctx.lineWidth = 1.5;
                } else {
                    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
                }
                ctx.stroke(); ctx.setLineDash([]);
                
                if (y < beadHeight) { 
                    ctx.fillStyle = '#666666'; 
                    ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2);
                }
            }
        }
    }, [grid, boardSize, showGrid, showBeadId, traceImgObj, traceOpacity]);

    // 监听关键状态变化，触发全量重绘
    useEffect(() => {
        redrawFullCanvas();
    }, [redrawFullCanvas]);

    // ================= 性能优化：局部重绘单元格 =================
    // (仅在拖拽期间调用，绕过 React 渲染周期，实现零延迟)
    const drawCellOnCanvas = (gx, gy, colorObj) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const cellSize = 24; 
        const axisOffset = 30;
        const px = axisOffset + gx * cellSize;
        const py = axisOffset + gy * cellSize;
        
        // 先用底层棋盘格覆写清空
        drawCheckerboard(ctx, px, py, cellSize, cellSize);

        // 如果有底图，在局部补上底图的对应碎片
        if (traceImgObj) {
            ctx.save();
            ctx.globalAlpha = traceOpacity;
            const gridW = boardSize.w * cellSize; 
            const gridH = boardSize.h * cellSize;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;
            let drawW, drawH, drawX, drawY;

            if (imgRatio > gridRatio) {
                drawW = gridW; drawH = gridW / imgRatio;
                drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2;
            } else {
                drawH = gridH; drawW = gridH * imgRatio;
                drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2;
            }
            
            // 计算当前格子在原图中的相对裁剪位置
            const relX = px - drawX;
            const relY = py - drawY;
            const scaleX = traceImgObj.width / drawW;
            const scaleY = traceImgObj.height / drawH;
            
            if (relX >= 0 && relX + cellSize <= drawW && relY >= 0 && relY + cellSize <= drawH) {
                ctx.drawImage(
                    traceImgObj, 
                    relX * scaleX, relY * scaleY, cellSize * scaleX, cellSize * scaleY,
                    px, py, cellSize, cellSize
                );
            }
            ctx.restore();
        }

        // 涂上新的颜色
        if (colorObj) {
            ctx.fillStyle = `rgb(${colorObj.rgb.join(',')})`;
            ctx.fillRect(px, py, cellSize, cellSize);
            if (showBeadId) {
                const luma = 0.299 * colorObj.rgb[0] + 0.587 * colorObj.rgb[1] + 0.114 * colorObj.rgb[2];
                ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                ctx.font = 'bold 11px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(colorObj.id, px + cellSize / 2, py + cellSize / 2);
            }
        }

        // 补齐被覆盖的局部网格线
        if (showGrid) {
            const drawLine = (x1, y1, x2, y2, isMajor) => {
                ctx.beginPath();
                ctx.moveTo(x1 + 0.5, y1 + 0.5); 
                ctx.lineTo(x2 + 0.5, y2 + 0.5);
                if (isMajor === 10) { ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 1.5; } 
                else if (isMajor === 5) { ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.7)'; ctx.lineWidth = 1.2; } 
                else { ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 0.5; }
                ctx.stroke(); ctx.setLineDash([]);
            };
            drawLine(px, py, px + cellSize, py, gy % 10 === 0 ? 10 : (gy % 5 === 0 ? 5 : 1));
            drawLine(px, py + cellSize, px + cellSize, py + cellSize, (gy+1) % 10 === 0 ? 10 : ((gy+1) % 5 === 0 ? 5 : 1));
            drawLine(px, py, px, py + cellSize, gx % 10 === 0 ? 10 : (gx % 5 === 0 ? 5 : 1));
            drawLine(px + cellSize, py, px + cellSize, py + cellSize, (gx+1) % 10 === 0 ? 10 : ((gx+1) % 5 === 0 ? 5 : 1));
        }
    };

    // ================= 坐标轴换算 =================
    const getGridCoordsFromEvent = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        let clientX = e.clientX, clientY = e.clientY;
        if (e.touches && e.touches.length > 0) { 
            clientX = e.touches[0].clientX; 
            clientY = e.touches[0].clientY; 
        }
        
        let scaleX = zoomValue === 'fit' ? canvas.width / rect.width : 1 / zoomValue;
        let scaleY = zoomValue === 'fit' ? canvas.height / rect.height : 1 / zoomValue;
        
        const x = (clientX - rect.left) * scaleX;
        const y = (clientY - rect.top) * scaleY;
        
        const axisOffset = 30, cellSize = 24;
        if (x < axisOffset || y < axisOffset) return null;
        return { gx: Math.floor((x - axisOffset) / cellSize), gy: Math.floor((y - axisOffset) / cellSize) };
    };

    // ================= 交互事件分发 =================
    const handlePointerDown = (e) => {
        if (activeTool === 'move' || !grid || grid.length === 0) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        try { e.target.setPointerCapture(e.pointerId); } catch(err){}
        
        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;

        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            
            // 油漆桶工具，触发 BFS 填充算法
            if (activeTool === 'fill') {
                fillArea(gx, gy, targetColorObj);
                return;
            }

            // 画笔或橡皮擦，开启局部高性能绘制模式
            isDrawingRef.current = true;
            currentActionGridRef.current = grid.map(row => [...row]); // 浅拷贝每一行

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
        const draftGrid = currentActionGridRef.current;
        
        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
           const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
           if (draftGrid[gy][gx]?.id !== targetColorObj?.id) {
              draftGrid[gy][gx] = targetColorObj;
              drawCellOnCanvas(gx, gy, targetColorObj);
           }
        }
    };

    const handlePointerUp = (e) => {
        if (!isDrawingRef.current) return;
        try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
        isDrawingRef.current = false;
        
        // 拖拽结束，将最终的网格同步给 React 状态，并存入历史栈
        if (currentActionGridRef.current) {
            const finalGrid = currentActionGridRef.current;
            setGrid([...finalGrid]); 
            pushHistory(finalGrid);
        }
        currentActionGridRef.current = null;
    };

    // 动态光标样式
    const getCursorStyle = () => {
        if (activeTool === 'eraser') return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/></svg>') 0 24, auto`;
        if (activeTool === 'fill') return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.22 8.54L15.46 4.78a2 2 0 0 0-2.83 0L3 14.41l3.59 3.59L19.22 8.54z"/><path d="M14 6l4 4"/><path d="M2 22h20"/><path d="M15 15l-4-4"/></svg>') 0 24, auto`;
        if (activeTool === 'pen') {
            const hex = MARD_PALETTE.find(c => c.id === activeColorId)?.rgb || [100,100,100];
            return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgb(${hex[0]},${hex[1]},${hex[2]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>') 0 24, auto`;
        }
        return 'grab';
    };

    return (
        <div ref={scrollRef} className={`flex-1 relative min-h-0 overflow-auto ${zoomValue === 'fit' ? 'flex items-center justify-center p-4' : ''}`}>
            {/* 这个内联样式保证画板在放大时能平滑居中且支持原生滚动 */}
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
                            cursor: getCursorStyle(),
                            ...(zoomValue === 'fit' ? { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' } : { width: '100%', height: '100%' })
                        }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                    />
                </div>
            </div>
            
            {/* 缩放数值悬浮提示 (可选) */}
            <div className="absolute bottom-4 right-4 bg-slate-800/80 text-white text-[10px] font-bold px-2 py-1 rounded backdrop-blur-sm pointer-events-none z-10">
                {zoomValue === 'fit' ? 'FIT' : `${Math.round(zoomValue * 100)}%`}
            </div>
        </div>
    );
};

export default DiyCanvas;