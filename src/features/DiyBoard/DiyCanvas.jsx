import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { drawCheckerboard } from '../../utils/canvasUtils';
import { MARD_PALETTE } from '../../constants/colors';
// === 新增：引入 Lab 色彩空间算法，用于智能匹配色卡 ===
import { rgbToLab, colorDistanceLab, PALETTE_WITH_LAB } from '../../utils/colorUtils';

// Bresenham 直线算法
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

// 注意这里接收了 setActiveTool 和 setActiveColorId
const DiyCanvas = ({ diyHook, activeTool, setActiveTool, activeColorId, setActiveColorId, showGrid = true, showBeadId = true }) => {
    const { boardSize, grid, setGrid, pushHistory, fillArea, traceImage, traceOpacity, isSymmetry, zoomResetTrigger } = diyHook;

    const canvasRef = useRef(null);
    const scrollRef = useRef(null);
    const isDrawingRef = useRef(false);
    const currentActionGridRef = useRef(null);
    
    const startPosRef = useRef(null);
    const previousLinePointsRef = useRef([]);

    const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });
    const [traceImgObj, setTraceImgObj] = useState(null);

    const { zoomValue, setZoomValue, isPinching, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

    useEffect(() => {
        const cleanup = attachZoomGestures(scrollRef.current, canvasRef);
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

    const redrawFullCanvas = useCallback(() => {
        if (!grid || grid.length === 0 || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const beadHeight = boardSize.h, beadWidth = boardSize.w;
        const cellSize = 24, axisOffset = 30;
        const gridW = beadWidth * cellSize, gridH = beadHeight * cellSize;
        
        const canvasW = Math.max(gridW + axisOffset + 40, 800);
        const canvasH = axisOffset + gridH + 40;

        canvas.width = canvasW; canvas.height = canvasH; 
        setCanvasPhysicalSize({ w: canvasW, h: canvasH });

        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        if (traceImgObj) {
            ctx.save(); ctx.globalAlpha = traceOpacity;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;
            let drawW, drawH, drawX, drawY;
            if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
            else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }
            ctx.drawImage(traceImgObj, drawX, drawY, drawW, drawH);
            ctx.restore();
        }

        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 11px Arial';
        
        for (let y = 0; y < beadHeight; y++) {
            for (let x = 0; x < beadWidth; x++) {
                const color = grid[y]?.[x];
                if (!color) continue;
                const px = axisOffset + x * cellSize, py = axisOffset + y * cellSize;
                ctx.fillStyle = `rgb(${color.rgb.join(',')})`; ctx.fillRect(px, py, cellSize, cellSize);
                if (showBeadId) {
                    const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
                    ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                    ctx.fillText(color.id, px + cellSize / 2, py + cellSize / 2);
                }
            }
        }

        if (showGrid) {
            ctx.font = '10px Arial';
            for (let x = 0; x <= beadWidth; x++) {
                const px = axisOffset + x * cellSize;
                ctx.beginPath(); ctx.moveTo(px + 0.5, axisOffset + 0.5); ctx.lineTo(px + 0.5, axisOffset + gridH + 0.5);
                ctx.lineWidth = (x % 10 === 0) ? 2 : (x % 5 === 0 ? 1.5 : 1);
                ctx.strokeStyle = (x % 10 === 0) ? 'rgba(79, 70, 229, 0.9)' : ((x % 5 === 0) ? 'rgba(79, 70, 229, 0.8)' : 'rgba(0,0,0,0.25)');
                ctx.stroke();
                if (x < beadWidth) { ctx.fillStyle = '#666666'; ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10); }
            }
            for (let y = 0; y <= beadHeight; y++) {
                const py = axisOffset + y * cellSize;
                ctx.beginPath(); ctx.moveTo(axisOffset + 0.5, py + 0.5); ctx.lineTo(axisOffset + gridW + 0.5, py + 0.5);
                ctx.lineWidth = (y % 10 === 0) ? 2 : (y % 5 === 0 ? 1.5 : 1);
                ctx.strokeStyle = (y % 10 === 0) ? 'rgba(79, 70, 229, 0.9)' : ((y % 5 === 0) ? 'rgba(79, 70, 229, 0.8)' : 'rgba(0,0,0,0.25)');
                ctx.stroke();
                if (y < beadHeight) { ctx.fillStyle = '#666666'; ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2); }
            }
            if (isSymmetry) {
                const centerPx = axisOffset + (beadWidth / 2) * cellSize;
                ctx.beginPath(); ctx.moveTo(centerPx, axisOffset); ctx.lineTo(centerPx, axisOffset + gridH);
                ctx.setLineDash([8, 8]); ctx.strokeStyle = '#ec4899'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
            }
        }
    }, [grid, boardSize, showGrid, showBeadId, traceImgObj, traceOpacity, isSymmetry]);

    useEffect(() => { redrawFullCanvas(); }, [redrawFullCanvas]);

    const drawCellOnCanvas = (gx, gy, colorObj) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const cellSize = 24, axisOffset = 30;
        const px = axisOffset + gx * cellSize, py = axisOffset + gy * cellSize;
        
        drawCheckerboard(ctx, px, py, cellSize, cellSize);

        if (traceImgObj) {
            ctx.save(); ctx.globalAlpha = traceOpacity;
            const gridW = boardSize.w * cellSize, gridH = boardSize.h * cellSize;
            const imgRatio = traceImgObj.width / traceImgObj.height;
            const gridRatio = gridW / gridH;
            let drawW, drawH, drawX, drawY;
            if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
            else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }
            
            const relX = px - drawX, relY = py - drawY;
            const scaleX = traceImgObj.width / drawW, scaleY = traceImgObj.height / drawH;
            if (relX >= 0 && relX + cellSize <= drawW && relY >= 0 && relY + cellSize <= drawH) {
                ctx.drawImage(traceImgObj, relX * scaleX, relY * scaleY, cellSize * scaleX, cellSize * scaleY, px, py, cellSize, cellSize);
            }
            ctx.restore();
        }

        if (colorObj) {
            ctx.fillStyle = `rgb(${colorObj.rgb.join(',')})`;
            ctx.fillRect(px, py, cellSize, cellSize);
            if (showBeadId) {
                const luma = 0.299 * colorObj.rgb[0] + 0.587 * colorObj.rgb[1] + 0.114 * colorObj.rgb[2];
                ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(colorObj.id, px + cellSize / 2, py + cellSize / 2);
            }
        }

        if (showGrid) {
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
            
            if (isSymmetry && (gx === Math.floor(boardSize.w / 2) || gx === Math.ceil(boardSize.w / 2) - 1)) redrawFullCanvas();
        }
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
        const axisOffset = 30, cellSize = 24;
        if (x < axisOffset || y < axisOffset) return null;
        return { gx: Math.floor((x - axisOffset) / cellSize), gy: Math.floor((y - axisOffset) / cellSize) };
    };

    const executeDraw = (gx, gy, targetColorObj, draftGrid) => {
        if (draftGrid[gy][gx]?.id !== targetColorObj?.id) { draftGrid[gy][gx] = targetColorObj; drawCellOnCanvas(gx, gy, targetColorObj); }
        if (isSymmetry && activeTool !== 'fill' && activeTool !== 'move') {
            const symX = boardSize.w - 1 - gx;
            if (symX >= 0 && symX < boardSize.w && symX !== gx) {
                if (draftGrid[gy][symX]?.id !== targetColorObj?.id) { draftGrid[gy][symX] = targetColorObj; drawCellOnCanvas(symX, gy, targetColorObj); }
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
            // ================= 新增：智能吸管取色逻辑 =================
            if (activeTool === 'picker') {
                // 1. 优先吸取：如果格子上面已经画了豆子，直接吸取豆子颜色
                if (grid[gy][gx]) {
                    setActiveColorId(grid[gy][gx].id);
                    setActiveTool('pen'); // 吸取成功后自动切回画笔
                    return;
                }
                
                // 2. 智能底图穿透吸取：如果格子是空的，且垫了底图，去原图上抠取像素
                if (traceImgObj) {
                    const cellSize = 24, axisOffset = 30;
                    const gridW = boardSize.w * cellSize;
                    const gridH = boardSize.h * cellSize;
                    const imgRatio = traceImgObj.width / traceImgObj.height;
                    const gridRatio = gridW / gridH;
                    let drawW, drawH, drawX, drawY;

                    if (imgRatio > gridRatio) {
                        drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2;
                    } else {
                        drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2;
                    }

                    // 找出当前点击格子中心点相对于图片的相对坐标
                    const px = axisOffset + gx * cellSize + cellSize / 2;
                    const py = axisOffset + gy * cellSize + cellSize / 2;
                    const relX = px - drawX, relY = py - drawY;

                    // 如果点击的位置在图片范围内
                    if (relX >= 0 && relX <= drawW && relY >= 0 && relY <= drawH) {
                        const scaleX = traceImgObj.width / drawW;
                        const scaleY = traceImgObj.height / drawH;
                        // 还原到高清底图的真实像素点
                        const imgX = Math.floor(relX * scaleX);
                        const imgY = Math.floor(relY * scaleY);

                        // 建一个只有 1x1 像素的隐形画布，把图片那个点的像素抠出来
                        const tempCanvas = document.createElement('canvas');
                        tempCanvas.width = 1; tempCanvas.height = 1;
                        const ctx = tempCanvas.getContext('2d');
                        ctx.drawImage(traceImgObj, imgX, imgY, 1, 1, 0, 0, 1, 1);
                        const data = ctx.getImageData(0, 0, 1, 1).data;
                        const r = data[0], g = data[1], b = data[2], a = data[3];

                        if (a > 20) { // 如果不是完全透明的背景
                            // 将 RGB 转换为 Lab 色彩空间，全库遍历找到视觉上最接近的拼豆颜色
                            const currentLab = rgbToLab([r, g, b]);
                            let minDistance = Infinity; let closestColor = PALETTE_WITH_LAB[0];
                            for (let color of PALETTE_WITH_LAB) {
                                const dist = colorDistanceLab(currentLab, color.lab);
                                if (dist < minDistance) { minDistance = dist; closestColor = color; }
                            }
                            setActiveColorId(closestColor.id); // 选中匹配的色号
                            setActiveTool('pen'); // 自动切回画笔
                            return;
                        }
                    }
                }
                
                // 3. 什么都没吸到，也切回画笔，防止卡死
                setActiveTool('pen');
                return;
            }
            // ========================================================

            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            if (activeTool === 'fill') { fillArea(gx, gy, targetColorObj); return; }

            isDrawingRef.current = true;
            currentActionGridRef.current = grid.map(row => [...row]);

            if (activeTool === 'line') {
                startPosRef.current = { x: gx, y: gy };
                previousLinePointsRef.current = [];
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
                previousLinePointsRef.current.forEach(pt => { drawCellOnCanvas(pt.x, pt.y, currentActionGridRef.current[pt.y][pt.x]); });
                allPoints.forEach(pt => { drawCellOnCanvas(pt.x, pt.y, targetColorObj); });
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
        // === 新增：吸管工具专属的准星箭头 ===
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
                        ref={canvasRef} 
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