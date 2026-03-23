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

const getShapePoints = (type, x0, y0, x1, y1) => {
    let pts = [];
    const addLine = (px0, py0, px1, py1) => pts.push(...getBresenhamLine(px0, py0, px1, py1));

    if (type === 'rect') {
        addLine(x0, y0, x1, y0); addLine(x1, y0, x1, y1);
        addLine(x1, y1, x0, y1); addLine(x0, y1, x0, y0);
    } else if (type === 'triangle') {
        const mx = Math.floor((x0 + x1) / 2);
        addLine(mx, y0, x1, y1); addLine(x1, y1, x0, y1); addLine(x0, y1, mx, y0);
    } else if (type === 'star') {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const R = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2;
        const r = R * 0.4;
        const v = [];
        for (let i = 0; i < 10; i++) {
            const angle = -Math.PI / 2 + i * Math.PI / 5;
            const rad = i % 2 === 0 ? R : r;
            v.push({ x: Math.round(cx + rad * Math.cos(angle)), y: Math.round(cy + rad * Math.sin(angle)) });
        }
        for (let i = 0; i < 10; i++) addLine(v[i].x, v[i].y, v[(i + 1) % 10].x, v[(i + 1) % 10].y);
    } else if (type === 'circle') {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const a = Math.abs(x1 - x0) / 2, b = Math.abs(y1 - y0) / 2;
        if (a === 0 && b === 0) return [{x: Math.round(cx), y: Math.round(cy)}];
        const steps = Math.max(16, Math.floor(Math.max(a, b) * 3.14)); 
        const v = [];
        for (let i = 0; i < steps; i++) {
            const angle = (i * 2 * Math.PI) / steps;
            v.push({ x: Math.round(cx + a * Math.cos(angle)), y: Math.round(cy + b * Math.sin(angle)) });
        }
        for (let i = 0; i < steps; i++) addLine(v[i].x, v[i].y, v[(i + 1) % steps].x, v[(i + 1) % steps].y);
    }
    
    const unique = []; const seen = new Set();
    pts.forEach(p => { const k = `${p.x},${p.y}`; if (!seen.has(k)) { seen.add(k); unique.push(p); } });
    return unique;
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

    // === 🚀 核心架构升级：新增第五图层 (选区悬浮层) 与极速 Ref ===
    const layerGridRef = useRef(document.createElement('canvas'));   
    const layerTraceRef = useRef(document.createElement('canvas'));  
    const layerBeadRef = useRef(document.createElement('canvas'));   
    const layerTextRef = useRef(document.createElement('canvas'));   
    const layerSelectionRef = useRef(document.createElement('canvas')); 
    
    // 选区与拖拽零延迟状态 (剥离 React State，保护渲染树)
    const selectionRef = useRef(null);
    const floatingDataRef = useRef(null);
    const dragHoleGridRef = useRef(null);
    const selectionStartRef = useRef(null);
    const dragStartRef = useRef(null);
    const initialFloatPosRef = useRef(null);

    const textSpritesRef = useRef({});
    const cellSize = 24; const axisOffset = 30;

    useEffect(() => {
        const cleanup = attachZoomGestures(scrollRef.current, mainCanvasRef);
        return () => { if (cleanup) cleanup(); };
    }, [attachZoomGestures]);

    useEffect(() => { if (zoomResetTrigger > 0) setZoomValue('fit'); }, [zoomResetTrigger, setZoomValue]);

    useEffect(() => {
        if (traceImage) { const img = new Image(); img.onload = () => setTraceImgObj(img); img.src = traceImage; } 
        else { setTraceImgObj(null); }
    }, [traceImage]);

    useEffect(() => {
        const gridW = boardSize.w * cellSize; const gridH = boardSize.h * cellSize;
        const canvasW = Math.max(gridW + axisOffset + 40, 800);
        const canvasH = axisOffset + gridH + 40;

        setCanvasPhysicalSize({ w: canvasW, h: canvasH });
        if (mainCanvasRef.current) { mainCanvasRef.current.width = canvasW; mainCanvasRef.current.height = canvasH; }

        // 初始化包括第五层在内的所有画布尺寸
        [layerGridRef.current, layerTraceRef.current, layerBeadRef.current, layerTextRef.current, layerSelectionRef.current].forEach(canvas => {
            canvas.width = canvasW; canvas.height = canvasH;
        });

        MARD_PALETTE.forEach(color => {
            const sprite = document.createElement('canvas'); sprite.width = cellSize; sprite.height = cellSize;
            const sCtx = sprite.getContext('2d', { alpha: true }); sCtx.textAlign = 'center'; sCtx.textBaseline = 'middle'; sCtx.font = 'bold 11px Arial';
            const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
            sCtx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
            sCtx.fillText(color.id, cellSize / 2, cellSize / 2);
            textSpritesRef.current[color.id] = sprite;
        });
    }, [boardSize]);

    useEffect(() => {
        const canvas = layerGridRef.current; const ctx = canvas.getContext('2d', { alpha: false });
        const gridW = boardSize.w * cellSize; const gridH = boardSize.h * cellSize;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

        if (showGrid) {
            ctx.font = '10px Arial'; ctx.fillStyle = '#666666'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const normalPath = new Path2D(), dashPath = new Path2D(), boldPath = new Path2D();

            for (let x = 0; x <= boardSize.w; x++) {
                const px = axisOffset + x * cellSize;
                const p = (x % 10 === 0) ? boldPath : (x % 5 === 0) ? dashPath : normalPath;
                p.moveTo(px + 0.5, axisOffset + 0.5); p.lineTo(px + 0.5, axisOffset + gridH + 0.5);
                if (x < boardSize.w) ctx.fillText(x + 1, px + cellSize / 2, axisOffset - 10);
            }
            for (let y = 0; y <= boardSize.h; y++) {
                const py = axisOffset + y * cellSize;
                const p = (y % 10 === 0) ? boldPath : (y % 5 === 0) ? dashPath : normalPath;
                p.moveTo(axisOffset + 0.5, py + 0.5); p.lineTo(axisOffset + gridW + 0.5, py + 0.5);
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

    useEffect(() => {
        const canvas = layerTraceRef.current; const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (traceImgObj) {
            ctx.save(); ctx.globalAlpha = traceOpacity;
            const gridW = boardSize.w * cellSize, gridH = boardSize.h * cellSize;
            const imgRatio = traceImgObj.width / traceImgObj.height, gridRatio = gridW / gridH;
            let drawW, drawH, drawX, drawY;
            if (imgRatio > gridRatio) { drawW = gridW; drawH = gridW / imgRatio; drawX = axisOffset; drawY = axisOffset + (gridH - drawH) / 2; } 
            else { drawH = gridH; drawW = gridH * imgRatio; drawY = axisOffset; drawX = axisOffset + (gridW - drawW) / 2; }
            ctx.drawImage(traceImgObj, drawX, drawY, drawW, drawH); ctx.restore();
        }
    }, [boardSize, traceImgObj, traceOpacity, canvasPhysicalSize]);

    const redrawBeadsAndText = useCallback(() => {
        // 🚀 核心逻辑更新：如果是悬浮状态，拼豆层渲染的是“挖去一个洞”的底图 (dragHoleGridRef)
        const activeGrid = dragHoleGridRef.current || grid;
        if (!activeGrid || activeGrid.length === 0) return;
        
        const beadCtx = layerBeadRef.current.getContext('2d'); const textCtx = layerTextRef.current.getContext('2d');
        beadCtx.clearRect(0, 0, layerBeadRef.current.width, layerBeadRef.current.height); textCtx.clearRect(0, 0, layerTextRef.current.width, layerTextRef.current.height);

        for (let y = 0; y < boardSize.h; y++) {
            for (let x = 0; x < boardSize.w; x++) {
                const color = activeGrid[y]?.[x]; if (!color) continue;
                const px = axisOffset + x * cellSize, py = axisOffset + y * cellSize;
                beadCtx.fillStyle = `rgb(${color.rgb.join(',')})`; beadCtx.fillRect(px, py, cellSize, cellSize);
                if (showBeadId && textSpritesRef.current[color.id]) textCtx.drawImage(textSpritesRef.current[color.id], px, py);
            }
        }
    }, [grid, boardSize, showBeadId]);

    useEffect(() => { redrawBeadsAndText(); }, [redrawBeadsAndText]);

    // === 🚀 新增：选区专属渲染函数（只在拖拽选区时高频执行，极限榨取 GPU） ===
    const redrawSelectionLayer = useCallback(() => {
        const canvas = layerSelectionRef.current;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const floatingData = floatingDataRef.current;
        const selection = selectionRef.current;

        if (floatingData) {
            // 画抠起来悬浮在空中的像素
            for (let fy = 0; fy < floatingData.h; fy++) {
                for (let fx = 0; fx < floatingData.w; fx++) {
                    const color = floatingData.pixels[fy][fx];
                    if (color) {
                        const px = axisOffset + (floatingData.x + fx) * cellSize;
                        const py = axisOffset + (floatingData.y + fy) * cellSize;
                        ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
                        ctx.fillRect(px, py, cellSize, cellSize);
                        if (showBeadId && textSpritesRef.current[color.id]) {
                            ctx.drawImage(textSpritesRef.current[color.id], px, py);
                        }
                    }
                }
            }
            // 悬浮像素的外框线
            const px = axisOffset + floatingData.x * cellSize;
            const py = axisOffset + floatingData.y * cellSize;
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 2;
            ctx.strokeRect(px, py, floatingData.w * cellSize, floatingData.h * cellSize);
            ctx.setLineDash([]);
        } else if (selection) {
            // 仅画静态选框
            const px = axisOffset + selection.x * cellSize;
            const py = axisOffset + selection.y * cellSize;
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 2;
            ctx.strokeRect(px, py, selection.w * cellSize, selection.h * cellSize);
            ctx.setLineDash([]);
        }
    }, [showBeadId]);

    const composeMainCanvas = useCallback(() => {
        if (!mainCanvasRef.current) return;
        if (mainCanvasRef.current.width !== layerGridRef.current.width || mainCanvasRef.current.height !== layerGridRef.current.height) {
            mainCanvasRef.current.width = layerGridRef.current.width; mainCanvasRef.current.height = layerGridRef.current.height;
        }
        const ctx = mainCanvasRef.current.getContext('2d', { alpha: false });
        
        // 🚀 终极合成压扁：将第五图层叠在最上面
        ctx.drawImage(layerGridRef.current, 0, 0); 
        ctx.drawImage(layerTraceRef.current, 0, 0);
        ctx.drawImage(layerBeadRef.current, 0, 0); 
        ctx.drawImage(layerTextRef.current, 0, 0);
        ctx.drawImage(layerSelectionRef.current, 0, 0); 
    }, []);

    useEffect(() => { composeMainCanvas(); }, [showGrid, isSymmetry, traceImgObj, traceOpacity, showBeadId, grid, composeMainCanvas, canvasPhysicalSize]);

    // === 🚀 新增：选区盖章函数 (将移动后的像素永久印入画板) ===
    const commitSelection = useCallback(() => {
        if (!floatingDataRef.current || !dragHoleGridRef.current) return;
        const floatingData = floatingDataRef.current;
        const newGrid = dragHoleGridRef.current.map(row => [...row]);
        
        // 将悬浮像素按当前新坐标写回
        let hasStamp = false;
        for (let fy = 0; fy < floatingData.h; fy++) {
            for (let fx = 0; fx < floatingData.w; fx++) {
                const cell = floatingData.pixels[fy][fx];
                if (cell) {
                    const targetX = floatingData.x + fx;
                    const targetY = floatingData.y + fy;
                    if (targetX >= 0 && targetX < boardSize.w && targetY >= 0 && targetY < boardSize.h) {
                        newGrid[targetY][targetX] = cell;
                        hasStamp = true;
                    }
                }
            }
        }
        
        // 触发更新，白嫖上个版本的超神 Diff 历史算法
        setGrid(newGrid);
        pushHistory(newGrid);
        
        // 状态清零
        floatingDataRef.current = null;
        selectionRef.current = null;
        dragHoleGridRef.current = null;
        
        redrawSelectionLayer();
        redrawBeadsAndText(); 
    }, [boardSize, setGrid, pushHistory, redrawSelectionLayer, redrawBeadsAndText]);

    // 🚀 当切换工具时，强制结束当前的悬浮移动并盖章
    useEffect(() => {
        if (activeTool !== 'select') {
            if (floatingDataRef.current) commitSelection();
            else if (selectionRef.current) {
                selectionRef.current = null;
                redrawSelectionLayer();
                composeMainCanvas();
            }
        }
    }, [activeTool, commitSelection, redrawSelectionLayer, composeMainCanvas]);

    const drawCellOnBuffers = (gx, gy, colorObj, shouldCompose = true) => {
        const px = axisOffset + gx * cellSize, py = axisOffset + gy * cellSize;
        const beadCtx = layerBeadRef.current.getContext('2d'), textCtx = layerTextRef.current.getContext('2d');
        beadCtx.clearRect(px, py, cellSize, cellSize); textCtx.clearRect(px, py, cellSize, cellSize);
        if (colorObj) {
            beadCtx.fillStyle = `rgb(${colorObj.rgb.join(',')})`; beadCtx.fillRect(px, py, cellSize, cellSize);
            if (showBeadId && textSpritesRef.current[colorObj.id]) textCtx.drawImage(textSpritesRef.current[colorObj.id], px, py);
        }
        if (shouldCompose) composeMainCanvas();
    };

    const getGridCoordsFromEvent = (e) => {
        const canvas = mainCanvasRef.current; if (!canvas) return null;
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
        let changed = false;
        if (draftGrid[gy][gx]?.id !== targetColorObj?.id) { 
            draftGrid[gy][gx] = targetColorObj; 
            drawCellOnBuffers(gx, gy, targetColorObj, false); 
            changed = true;
        }
        if (isSymmetry && activeTool !== 'fill' && activeTool !== 'move') {
            const symX = boardSize.w - 1 - gx;
            if (symX >= 0 && symX < boardSize.w && symX !== gx) {
                if (draftGrid[gy][symX]?.id !== targetColorObj?.id) { 
                    draftGrid[gy][symX] = targetColorObj; 
                    drawCellOnBuffers(symX, gy, targetColorObj, false); 
                    changed = true;
                }
            }
        }
        if (changed) composeMainCanvas(); 
    };

    const handlePointerDown = (e) => {
        if (activeTool === 'move' || !grid || grid.length === 0) return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        try { e.target.setPointerCapture(e.pointerId); } catch(err){}
        
        const coords = getGridCoordsFromEvent(e); if (!coords) return;
        const { gx, gy } = coords;

        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
            
            // === 🚀 选区交互引擎：精准切分动作状态 ===
            if (activeTool === 'select') {
                const floatingData = floatingDataRef.current;
                const selection = selectionRef.current;

                if (floatingData) {
                    // 情况 A：点在了已悬浮的像素块内，准备拖拽
                    if (gx >= floatingData.x && gx < floatingData.x + floatingData.w && gy >= floatingData.y && gy < floatingData.y + floatingData.h) {
                        isDrawingRef.current = 'dragging_float';
                        dragStartRef.current = { x: gx, y: gy };
                        initialFloatPosRef.current = { x: floatingData.x, y: floatingData.y };
                    } else {
                        // 情况 B：点在了悬浮像素外围，直接印下旧印章，并立刻开始拉新选区
                        commitSelection();
                        isDrawingRef.current = 'drawing_selection';
                        selectionStartRef.current = { x: gx, y: gy };
                        selectionRef.current = { x: gx, y: gy, w: 1, h: 1 };
                        redrawSelectionLayer();
                        composeMainCanvas();
                    }
                } else if (selection) {
                    // 情况 C：点在了未抠起的选区内，执行“抠图”动作
                    if (gx >= selection.x && gx < selection.x + selection.w && gy >= selection.y && gy < selection.y + selection.h) {
                        const holeGrid = grid.map(row => [...row]);
                        const pixels = [];
                        let hasPixels = false;
                        
                        // 裁剪并记录数据
                        for (let fy = 0; fy < selection.h; fy++) {
                            const row = [];
                            for (let fx = 0; fx < selection.w; fx++) {
                                const cy = selection.y + fy;
                                const cx = selection.x + fx;
                                const cell = grid[cy]?.[cx] || null;
                                row.push(cell);
                                if (cell) {
                                    hasPixels = true;
                                    holeGrid[cy][cx] = null; // 在原画板上打一个洞
                                }
                            }
                            pixels.push(row);
                        }
                        
                        if (hasPixels) {
                            dragHoleGridRef.current = holeGrid;
                            floatingDataRef.current = { pixels, w: selection.w, h: selection.h, x: selection.x, y: selection.y };
                            selectionRef.current = null;
                            
                            redrawBeadsAndText(); // 重绘画板（显示底图的洞）
                            redrawSelectionLayer(); // 渲染第五层（显示悬浮块）
                            composeMainCanvas();
                            
                            // 抠图完成的瞬间，直接无缝切入拖拽状态
                            isDrawingRef.current = 'dragging_float';
                            dragStartRef.current = { x: gx, y: gy };
                            initialFloatPosRef.current = { x: selection.x, y: selection.y };
                        } else {
                            // 空选区，直接重拉
                            selectionRef.current = null;
                            isDrawingRef.current = 'drawing_selection';
                            selectionStartRef.current = { x: gx, y: gy };
                            selectionRef.current = { x: gx, y: gy, w: 1, h: 1 };
                            redrawSelectionLayer(); composeMainCanvas();
                        }
                    } else {
                        // 情况 D：点在选区外围，直接清除旧选区，重拉
                        selectionRef.current = null;
                        isDrawingRef.current = 'drawing_selection';
                        selectionStartRef.current = { x: gx, y: gy };
                        selectionRef.current = { x: gx, y: gy, w: 1, h: 1 };
                        redrawSelectionLayer(); composeMainCanvas();
                    }
                } else {
                    // 情况 E：白纸一张，直接拉选区
                    isDrawingRef.current = 'drawing_selection';
                    selectionStartRef.current = { x: gx, y: gy };
                    selectionRef.current = { x: gx, y: gy, w: 1, h: 1 };
                    redrawSelectionLayer(); composeMainCanvas();
                }
                return;
            }

            if (activeTool === 'picker') {
                if (grid[gy][gx]) { setActiveColorId(grid[gy][gx].id); setActiveTool('pen'); return; }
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
                        const ctx = tempCanvas.getContext('2d'); ctx.drawImage(traceImgObj, imgX, imgY, 1, 1, 0, 0, 1, 1);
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

            if (activeTool === 'line' || activeTool.startsWith('shape-')) {
                startPosRef.current = { x: gx, y: gy }; previousLinePointsRef.current = [];
            } else {
                executeDraw(gx, gy, targetColorObj, currentActionGridRef.current);
            }
        }
    };

    const handlePointerMove = (e) => {
        if (!isDrawingRef.current || activeTool === 'move' || activeTool === 'fill' || activeTool === 'picker') return;
        if (!e.isPrimary) return;
        if(e.cancelable) e.preventDefault();
        
        const coords = getGridCoordsFromEvent(e); if (!coords) return;
        const { gx, gy } = coords;
        
        if (gy >= 0 && gy < boardSize.h && gx >= 0 && gx < boardSize.w) {
            
            // === 🚀 高频刷新：只更新坐标与第五图层，无情榨干浏览器性能 ===
            if (activeTool === 'select') {
                if (isDrawingRef.current === 'drawing_selection') {
                    const sx = selectionStartRef.current.x;
                    const sy = selectionStartRef.current.y;
                    const minX = Math.max(0, Math.min(sx, gx));
                    const maxX = Math.min(boardSize.w - 1, Math.max(sx, gx));
                    const minY = Math.max(0, Math.min(sy, gy));
                    const maxY = Math.min(boardSize.h - 1, Math.max(sy, gy));
                    
                    selectionRef.current = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
                    redrawSelectionLayer();
                    composeMainCanvas();
                } else if (isDrawingRef.current === 'dragging_float') {
                    const dx = gx - dragStartRef.current.x;
                    const dy = gy - dragStartRef.current.y;
                    floatingDataRef.current.x = initialFloatPosRef.current.x + dx;
                    floatingDataRef.current.y = initialFloatPosRef.current.y + dy;
                    redrawSelectionLayer();
                    composeMainCanvas();
                }
                return;
            }

            if (!currentActionGridRef.current) return;
            const targetColorObj = activeTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeColorId);
            
            if (activeTool === 'line' || activeTool.startsWith('shape-')) {
                const start = startPosRef.current;
                
                let basePoints = [];
                if (activeTool === 'line') basePoints = getBresenhamLine(start.x, start.y, gx, gy);
                else {
                    const shapeType = activeTool.split('-')[1];
                    basePoints = getShapePoints(shapeType, start.x, start.y, gx, gy);
                }

                let allPoints = [...basePoints];
                
                if (isSymmetry) {
                    basePoints.forEach(pt => {
                        const symX = boardSize.w - 1 - pt.x;
                        if (symX >= 0 && symX < boardSize.w && symX !== pt.x) allPoints.push({ x: symX, y: pt.y });
                    });
                }
                
                previousLinePointsRef.current.forEach(pt => { drawCellOnBuffers(pt.x, pt.y, currentActionGridRef.current[pt.y][pt.x], false); });
                allPoints.forEach(pt => { drawCellOnBuffers(pt.x, pt.y, targetColorObj, false); });
                previousLinePointsRef.current = allPoints;
                
                composeMainCanvas(); 
            } else {
                executeDraw(gx, gy, targetColorObj, currentActionGridRef.current);
            }
        }
    };

    const handlePointerUp = (e) => {
        if (!isDrawingRef.current) return;
        try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
        isDrawingRef.current = false;
        
        // 🚀 对于选区工具，抬起手指不需要盖章(记录历史)，允许玩家多次拖拽定位
        if (activeTool === 'select') return;
        
        if (currentActionGridRef.current) {
            const finalGrid = currentActionGridRef.current;
            if (activeTool === 'line' || activeTool.startsWith('shape-')) {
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
        
        // 🚀 选区专用十字光标
        if (activeTool === 'line' || activeTool.startsWith('shape-') || activeTool === 'select') return 'crosshair';
        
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