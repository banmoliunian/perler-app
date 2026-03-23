import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { drawCheckerboard } from '../../utils/canvasUtils';
import { MARD_PALETTE } from '../../constants/colors';
import { rgbToLab, colorDistanceLab, PALETTE_WITH_LAB } from '../../utils/colorUtils';

const getBresenhamLine = (x0, y0, x1, y1) => {
    const points = [];
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    let sx = (x0 < x1) ? 1 : -1, sy = (y0 < y1) ? 1 : -1;
    let err = dx - dy;
    while (true) {
        points.push({ x: x0, y: y0 });
        if (x0 === x1 && y0 === y1) break;
        let e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
    }
    return points;
};

const DiyCanvas = ({ diyHook, activeTool, setActiveTool, activeColorId, setActiveColorId, showGrid = true, showBeadId = true }) => {
    const { boardSize, grid, setGrid, pushHistory, fillArea, traceImage, traceOpacity, isSymmetry, zoomResetTrigger } = diyHook;

    const mainCanvasRef = useRef(null);
    const scrollRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentActionGridRef = useRef(null);
    
    const startPosRef = useRef(null);
    const previousLinePointsRef = useRef([]);

    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    const [traceImgObj, setTraceImgObj] = useState(null);

    const { zoomValue, setZoomValue, isPinching, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

    // 🚀 四重离屏画布架构 (Quad-Buffer Architecture)
    const layerGridRef = useRef(document.createElement('canvas'));   // 第一层：网格与背景
    const layerTraceRef = useRef(document.createElement('canvas'));  // 第二层：临摹底图
    const layerBeadRef = useRef(document.createElement('canvas'));   // 第三层：拼豆色块
    const layerTextRef = useRef(document.createElement('canvas'));   // 第四层：拼豆色号

    // 预渲染色号字帖 (Sprite)
    const textSpritesRef = useRef({});

    const cellSize = 24;
    const axisOffset = 30;

    useEffect(() => {
        const cleanup = attachZoomGestures(scrollRef.current, mainCanvasRef);
        return () => { if (cleanup) cleanup(); };
    }, [attachZoomGestures]);

    useEffect(() => {
        if (zoomResetTrigger > 0) setZoomValue('fit');
    }, [zoomResetTrigger, setZoomValue]);

    useEffect(() => {
        if (traceImage) {
            const img = new Image(); img.onload = () => setTraceImgObj(img); img.src = traceImage;
        } else { setTraceImgObj(null); }
    }, [traceImage]);

    // 初始化所有画布尺寸，并预渲染字帖
    useEffect(() => {
        const gridW = boardSize.w * cellSize;
        const gridH = boardSize.h * cellSize;
        const canvasW = Math.max(gridW + axisOffset + 40, 800);
        const canvasH = axisOffset + gridH + 40;

        setCanvasPhysicalSize({ w: canvasW, h: canvasH });

        // === 🚀 核心修复点：将计算好的高清物理尺寸，同步给真正显示的主画布！ ===
        if (mainCanvasRef.current) {
            mainCanvasRef.current.width = canvasW;
            mainCanvasRef.current.height = canvasH;
        }

        [layerGridRef.current, layerTraceRef.current, layerBeadRef.current, layerTextRef.current].forEach(canvas => {
            canvas.width = canvasW; canvas.height = canvasH;
        });

        // 生成字帖缓存
        MARD_PALETTE.forEach(color => {
            const sprite = document.createElement('canvas');
            sprite.width = cellSize; sprite.height = cellSize;
            const sCtx = sprite.getContext('2d', { alpha: true });
            sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle'; sCtx.font = 'bold 11px Arial';
            const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
            sCtx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
            sCtx.fillText(color.id, cellSize / 2, cellSize / 2);
            textSpritesRef.current[color.id] = sprite;
        });

    }, [boardSize]);

    // === Layer 1: 渲染网格层 (极少触发) ===
    useEffect(() => {
        const canvas = layerGridRef.current;
        const ctx = canvas.getContext('2d', { alpha: false });
        const gridW = boardSize.w * cellSize;
        const gridH = boardSize.h * cellSize;

        ctx.fillStyle = '#ffffff'; 
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        if (showGrid) {
            ctx.font = '10px Arial';
            ctx.fillStyle = '#666666';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const normalPath = new Path2D();
            const dashPath = new Path2D();
            const boldPath = new Path2D();

            for (let x = 0; x <= boardSize.w; x++) {
                const px = axisOffset + x * cellSize;
                const p = (x % 10 === 0) ? boldPath : (x % 5 === 0) ? dashPath : normalPath;
                p.moveTo(px + 0.5, axisOffset + 0.5);
                p.lineTo(px + 0.5, axisOffset + gridH + 0.5);
                if (x < boardSize.w) ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10);
            }

            for (let y = 0; y <= boardSize.h; y++) {
                const py = axisOffset + y * cellSize;
                const p = (y % 10 === 0) ? boldPath : (y % 5 === 0) ? dashPath : normalPath;
                p.moveTo(axisOffset + 0.5, py + 0.5);
                p.lineTo(axisOffset + gridW + 0.5, py + 0.5);
                if (y < boardSize.h) ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2);
            }

            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.stroke(normalPath);
            ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.8)'; ctx.lineWidth = 1.5; ctx.stroke(dashPath);
            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 2; ctx.stroke(boldPath);

            if (isSymmetry) {
                const centerPx = axisOffset + (boardSize.w / 2) * cellSize;
                ctx.beginPath(); ctx.moveTo(centerPx, axisOffset); ctx.lineTo(centerPx, axisOffset + gridH);
                ctx.setLineDash([8, 8]); ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
            }
        }
    }, [boardSize, showGrid, isSymmetry, canvasPhysicalSize]);

    // === Layer 2: 渲染底图层 (仅在图片改变时触发) ===
    useEffect(() => {
        const canvas = layerTraceRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (traceImgObj) {
            ctx.save(); 
            ctx.globalAlpha = traceOpacity;
            const gridW = boardSize.w * cellSize;
            const gridH = boardSize.h * cellSize;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;
            
            let drawW, drawH, drawX, drawY;
            if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
            else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }
            
            ctx.drawImage(traceImgObj, drawX, drawY, drawW, drawH);
            ctx.restore();
        }
    }, [boardSize, traceImgObj, traceOpacity, canvasPhysicalSize]);

    // === Layer 3 & 4: 渲染拼豆色块层与色号层 (全量重绘) ===
    const redrawBeadsAndText = useCallback(() => {
        if (!grid || grid.length === 0) return;
        
        const beadCtx = layerBeadRef.current.getContext('2d');
        const textCtx = layerTextRef.current.getContext('2d');
        
        beadCtx.clearRect(0, 0, layerBeadRef.current.width, layerBeadRef.current.height);
        textCtx.clearRect(0, 0, layerTextRef.current.width, layerTextRef.current.height);

        for (let y = 0; y < boardSize.h; y++) {
            for (let x = 0; x < boardSize.w; x++) {
                const color = grid[y]?.[x];
                if (!color) continue;
                const px = axisOffset + x * cellSize;
                const py = axisOffset + y * cellSize;
                
                beadCtx.fillStyle = `rgb(${color.rgb.join(',')})`;
                beadCtx.fillRect(px, py, cellSize, cellSize);

                if (showBeadId && textSpritesRef.current[color.id]) {
                    textCtx.drawImage(textSpritesRef.current[color.id], px, py);
                }
            }
        }
    }, [grid, boardSize, showBeadId]);

    useEffect(() => {
        redrawBeadsAndText();
    }, [redrawBeadsAndText]);


    // === 🚀 终极合成：将四个离屏图层压扁渲染到主屏幕 (超高帧率) ===
    const composeMainCanvas = useCallback(() => {
        if (!mainCanvasRef.current) return;
        
        // 🚀 双保险：在每次合成前，再次确认主画布的物理尺寸没有因为异常缩小
        if (mainCanvasRef.current.width !== layerGridRef.current.width || mainCanvasRef.current.height !== layerGridRef.current.height) {
            mainCanvasRef.current.width = layerGridRef.current.width;
            mainCanvasRef.current.height = layerGridRef.current.height;
        }

        const ctx = mainCanvasRef.current.getContext('2d', { alpha: false });
        
        // 依次盖图层
        ctx.drawImage(layerGridRef.current, 0, 0);
        ctx.drawImage(layerTraceRef.current, 0, 0);
        ctx.drawImage(layerBeadRef.current, 0, 0);
        ctx.drawImage(layerTextRef.current, 0, 0);
        
    }, []);

    // 任何图层变动后，立刻合成
    useEffect(() => {
        composeMainCanvas();
    }, [showGrid, isSymmetry, traceImgObj, traceOpacity, showBeadId, grid, composeMainCanvas, canvasPhysicalSize]);


    // ==========================================
    // 绘画逻辑优化：局部更新离屏缓冲，再合成
    // ==========================================
    const drawCellOnBuffers = (gx, gy, colorObj) => {
        const px = axisOffset + gx * cellSize, py = axisOffset + gy * cellSize;
        const beadCtx = layerBeadRef.current.getContext('2d');
        const textCtx = layerTextRef.current.getContext('2d');

        beadCtx.clearRect(px, py, cellSize, cellSize);
        textCtx.clearRect(px, py, cellSize, cellSize);

        if (colorObj) {
            beadCtx.fillStyle = `rgb(${colorObj.rgb.join(',')})`;
            beadCtx.fillRect(px, py, cellSize, cellSize);
            if (showBeadId && textSpritesRef.current[colorObj.id]) {
                textCtx.drawImage(textSpritesRef.current[colorObj.id], px, py);
            }
        }

        composeMainCanvas();
    };

    const getGridCoordsFromEvent = (e) => {
        const canvas = mainCanvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        let clientX = e.clientX, clientY = e.clientY;
        if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; clientY = e.touches[0].clientY; }
        let scaleX = zoomValue === 'fit' ? canvas.width / rect.width : 1 / zoomValue;
        let scaleY = zoomValue === 'fit' ? canvas.height / rect.height : 1 / zoomValue;
        const x = (clientX - rect.left) * scaleX, y = (clientY - rect.top) * scaleY;
        if (x < axisOffset || y < axisOffset) return null;
        return { gx: Math.floor((x - axisOffset) / cellSize), gy: Math.floor((y - axisOffset) / cellSize) };
    };

    const executeDraw = (gx, gy, targetColorObj, draftGrid) => {
        if (draftGrid[gy][gx]?.id !== targetColorObj?.id) { 
            draftGrid[gy][gx] = targetColorObj; 
            drawCellOnBuffers(gx, gy, targetColorObj); 
        }
        if (isSymmetry && activeTool !== 'fill' && activeTool !== 'move') {
            const symX = boardSize.w - 1 - gx;
            if (symX >= 0 && symX < boardSize.w && symX !== gx) {
                if (draftGrid[gy][symX]?.id !== targetColorObj?.id) { 
                    draftGrid[gy][symX] = targetColorObj; 
                    drawCellOnBuffers(symX, gy, targetColorObj); 
                }
            }
        }
    };

    const handlePointerDown = (e) => {
        if (activeTool === 'move' || !grid || grid.length === 0) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        try { e.target.setPointerCapture(e.pointerId); } catch(err){}
        
        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;

        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
            if (activeTool === 'picker') {
                if (grid[gy][gx]) {
                    setActiveColorId(grid[gy][gx].id); setActiveTool('pen'); return;
                }
                if (traceImgObj) {
                    const gridW = boardSize.w * cellSize, gridH = boardSize.h * cellSize;
                    const imgRatio = traceImgObj.width / traceImgObj.height, gridRatio = gridW / gridH;
                    let drawW, drawH, drawX, drawY;

                    if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
                    else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }

                    const px = axisOffset + gx * cellSize + cellSize / 2, py = axisOffset + gy * cellSize + cellSize / 2;
                    const relX = px - drawX, relY = py - drawY;

                    if (relX >= 0 && relX <= drawW && relY >= 0 && relY <= drawH) {
                        const scaleX = traceImgObj.width / drawW, scaleY = traceImgObj.height / drawH;
                        const imgX = Math.floor(relX * scaleX), imgY = Math.floor(relY * scaleY);
                        const tempCanvas = document.createElement('canvas'); tempCanvas.width = 1; tempCanvas.height = 1;
                        const ctx = tempCanvas.getContext('2d');
                        ctx.drawImage(traceImgObj, imgX, imgY, 1, 1, 0, 0, 1, 1);
                        const data = ctx.getImageData(0, 0, 1, 1).data;
                        if (data[3] > 20) { 
                            const currentLab = rgbToLab([data[0], data[1], data[2]]);
                            let minDistance = Infinity; let closestColor = PALETTE_WITH_LAB[0];
                            for (let color of PALETTE_WITH_LAB) {
                                const dist = colorDistanceLab(currentLab, color.lab);
                                if (dist < minDistance) { minDistance = dist; closestColor = color; }
                            }
                            setActiveColorId(closestColor.id); setActiveTool('pen'); return;
                        }
                    }
                }
                setActiveTool('pen'); return;
            }

            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            if (activeTool === 'fill') { fillArea(gx, gy, targetColorObj); return; }

            isDrawingRef.current = true;
            currentActionGridRef.current = grid.map(row => [...row]);

            if (activeTool === 'line') {
                startPosRef.current = { x: gx, y: gy }; previousLinePointsRef.current = [];
            } else {
                executeDraw(gx, gy, targetColorObj, currentActionGridRef.current);
            }
        }
    };

    const handlePointerMove = (e) => {
        if (!isDrawingRef.current || activeTool === 'move' || activeTool === 'fill' || activeTool === 'picker' || !currentActionGridRef.current) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        
        const coords = getGridCoordsFromEvent(e);
        if (!coords) return;
        const { gx, gy } = coords;
        
        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            
            if (activeTool === 'line') {
                const start = startPosRef.current;
                const basePoints = getBresenhamLine(start.x, start.y, gx, gy);
                let allPoints = [...basePoints];
                if (isSymmetry) {
                    basePoints.forEach(pt => {
                        const symX = boardSize.w - 1 - pt.x;
                        if (symX >= 0 && symX < boardSize.w && symX !== pt.x) allPoints.push({ x: symX, y: pt.y });
                    });
                }
                
                previousLinePointsRef.current.forEach(pt => { drawCellOnBuffers(pt.x, pt.y, currentActionGridRef.current[pt.y][pt.x]); });
                allPoints.forEach(pt => { drawCellOnBuffers(pt.x, pt.y, targetColorObj); });
                previousLinePointsRef.current = allPoints;
            } else {
                executeDraw(gx, gy, targetColorObj, currentActionGridRef.current);
            }
        }
    };

    const handlePointerUp = (e) => {
        if (!isDrawingRef.current) return;
        try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
        isDrawingRef.current = false;
        
        if (currentActionGridRef.current) {
            const finalGrid = currentActionGridRef.current;
            if (activeTool === 'line') {
                const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
                previousLinePointsRef.current.forEach(pt => { finalGrid[pt.y][pt.x] = targetColorObj; });
            }
            setGrid([...finalGrid]); 
            pushHistory(finalGrid);
        }
        currentActionGridRef.current = null;
    };

    const getCursorStyle = () => {
        if (activeTool === 'eraser') return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/></svg>') 0 24, auto`;
        if (activeTool === 'fill') return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.22 8.54L15.46 4.78a2 2 0 0 0-2.83 0L3 14.41l3.59 3.59L19.22 8.54z"/><path d="M14 6l4 4"/><path d="M2 22h20"/><path d="M15 15l-4-4"/></svg>') 0 24, auto`;
        if (activeTool === 'line') return 'crosshair';
        if (activeTool === 'picker') return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3 3"/><path d="M19.3 5.3a2.4 2.4 0 0 0-3.4 0l-1.3 1.3 3.4 3.4 1.3-1.3a2.4 2.4 0 0 0 0-3.4Z"/></svg>') 0 24, auto`;
        if (activeTool === 'pen') {
            const hex = MARD_PALETTE.find(c => c.id === activeColorId)?.rgb || [100,100,100];
            return `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgb(${hex[0]},${hex[1]},${hex[2]})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>') 0 24, auto`;
        }
        return 'grab';
    };

    return (
        <div ref={scrollRef} className={`flex-1 relative min-h-0 overflow-auto ${zoomValue === 'fit' ? 'flex items-center justify-center p-4' : ''}`}>
            <div className={`min-w-full min-h-full ${zoomValue === 'fit' ? 'flex items-center justify-center' : 'inline-block p-10 md:p-16'}`}>
                <div 
                    className={`relative bg-white shadow-2xl ring-1 ring-slate-900/5 origin-top-left mx-auto rounded-md ${zoomValue === 'fit' ? 'max-w-full max-h-full' : ''} ${!isPinching ? 'transition-transform duration-200 ease-out' : ''}`}
                    style={zoomValue !== 'fit' ? { width: `${canvasPhysicalSize.w}px`, height: `${canvasPhysicalSize.h}px`, transform: `scale(${zoomValue})`, transformOrigin: '0 0' } : {}}
                >
                    <canvas 
                        ref={mainCanvasRef} 
                        // === 🚀 这里也明确绑定了物理尺寸，防止任何框架层面的意外重置 ===
                        width={canvasPhysicalSize.w || 800} 
                        height={canvasPhysicalSize.h || 600}
                        className={`block rounded-md select-none shadow-sm ${activeTool !== 'move' ? 'touch-none' : 'touch-auto'}`} 
                        style={{ imageRendering: 'pixelated', cursor: getCursorStyle(), ...(zoomValue === 'fit' ? { maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' } : { width: '100%', height: '100%' }) }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                    />
                </div>
            </div>
            
            {zoomValue !== 'fit' && (
                <div className="absolute top-4 right-4 bg-slate-800/80 text-white text-[10px] font-bold px-2 py-1 rounded backdrop-blur-sm pointer-events-none z-10">
                    {Math.round(zoomValue * 100)}%
                </div>
            )}
        </div>
    );
};

export default DiyCanvas;