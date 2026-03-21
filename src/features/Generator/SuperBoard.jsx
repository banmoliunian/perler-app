import React, { useRef, useEffect, useState, useCallback } from 'react';
import { ChevronLeft, Sparkles, Undo, ZoomOut, ZoomIn, Palette, Hand, Pencil, Eraser } from 'lucide-react';
import { useCanvasZoom } from '../../hooks/useCanvasZoom';
import { drawCheckerboard } from '../../utils/canvasUtils';
import { MARD_PALETTE } from '../../constants/colors';

const SuperBoard = ({ 
  patternGrid, 
  setPatternGrid, 
  history, 
  setHistory, 
  colorStats,
  onClose,
  openColorPicker,
  showGrid = true,
  showBeadId = true
}) => {
  const [superEditTool, setSuperEditTool] = useState('move'); 
  const [activeDrawColor, setActiveDrawColor] = useState('');
  
  const superCanvasRef = useRef(null); 
  const superScrollRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentActionGridRef = useRef(null);
  
  const [canvasPhysicalSize, setCanvasPhysicalSize] = useState({ w: 0, h: 0 });

  // 引入双指缩放 Hook
  const { zoomValue, setZoomValue, isPinching, handleZoomIn, handleZoomOut, attachZoomGestures } = useCanvasZoom(canvasPhysicalSize);

  // 初始化画笔颜色
  useEffect(() => {
    if (!activeDrawColor && colorStats.length > 0) { 
      setActiveDrawColor(colorStats[0].id);
    }
  }, [colorStats, activeDrawColor]);

  // 绑定缩放手势
  useEffect(() => {
    const cleanup = attachZoomGestures(superScrollRef.current, superCanvasRef);
    return () => { if (cleanup) cleanup(); };
  }, [attachZoomGestures]);

  // 完整画布全量重绘逻辑
  const redrawFullCanvas = useCallback(() => {
    if (!patternGrid || !superCanvasRef.current) return;
    const canvas = superCanvasRef.current;
    const ctx = canvas.getContext('2d');
    const beadHeight = patternGrid.length;
    if(beadHeight === 0) return;
    const beadWidth = patternGrid[0].length;

    const cellSize = 24; 
    const axisOffset = 30;
    const gridW = beadWidth * cellSize; 
    const gridH = beadHeight * cellSize;
    
    // 超级画板不需要底部图例，仅需留出适当边距
    const canvasW = Math.max(gridW + axisOffset + 40, 800);
    const canvasH = axisOffset + gridH + 40;

    canvas.width = canvasW; 
    canvas.height = canvasH; 
    setCanvasPhysicalSize({ w: canvasW, h: canvasH });

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawCheckerboard(ctx, axisOffset, axisOffset, gridW, gridH);

    ctx.textAlign = 'center'; 
    ctx.textBaseline = 'middle'; 
    ctx.font = 'bold 11px Arial';
    
    for (let y = 0; y < beadHeight; y++) {
      for (let x = 0; x < beadWidth; x++) {
        const color = patternGrid[y][x];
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

    if (showGrid) {
      ctx.font = '10px Arial';
      for (let x = 0; x <= beadWidth; x++) {
        const px = axisOffset + x * cellSize;
        ctx.beginPath(); 
        ctx.moveTo(px + 0.5, axisOffset + 0.5); 
        ctx.lineTo(px + 0.5, axisOffset + gridH + 0.5);
        if (x % 10 === 0) { 
            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 1.5;
        } else if (x % 5 === 0) { 
            ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.7)'; ctx.lineWidth = 1.2; 
        } else { 
            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 0.5; 
        }
        ctx.stroke(); 
        ctx.setLineDash([]);
        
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
            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 1.5;
        } else if (y % 5 === 0) { 
            ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.7)'; ctx.lineWidth = 1.2; 
        } else { 
            ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 0.5; 
        }
        ctx.stroke(); 
        ctx.setLineDash([]);
        
        if (y < beadHeight) { 
            ctx.fillStyle = '#666666'; 
            ctx.fillText(y + 1, axisOffset - 15, py + cellSize / 2);
        }
      }
    }
  }, [patternGrid, showGrid, showBeadId]);

  useEffect(() => {
    redrawFullCanvas();
  }, [redrawFullCanvas]);

  // 局部重绘单元格 (用于点涂，提升性能)
  const drawCellOnCanvas = (gx, gy, colorObj) => {
    const canvas = superCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cellSize = 24; 
    const axisOffset = 30;
    const px = axisOffset + gx * cellSize;
    const py = axisOffset + gy * cellSize;
    
    // 先绘制棋盘格底色清空该区域
    drawCheckerboard(ctx, px, py, cellSize, cellSize);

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

    // 补齐被覆盖的网格线
    if (showGrid) {
        const drawLine = (x1, y1, x2, y2, isMajor) => {
            ctx.beginPath();
            ctx.moveTo(x1 + 0.5, y1 + 0.5); 
            ctx.lineTo(x2 + 0.5, y2 + 0.5);
            if (isMajor === 10) { 
                ctx.setLineDash([]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.9)'; ctx.lineWidth = 1.5; 
            } else if (isMajor === 5) { 
                ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(79, 70, 229, 0.7)'; ctx.lineWidth = 1.2; 
            } else { 
                ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 0.5; 
            }
            ctx.stroke();
            ctx.setLineDash([]);
        };
        drawLine(px, py, px + cellSize, py, gy % 10 === 0 ? 10 : (gy % 5 === 0 ? 5 : 1));
        drawLine(px, py + cellSize, px + cellSize, py + cellSize, (gy+1) % 10 === 0 ? 10 : ((gy+1) % 5 === 0 ? 5 : 1));
        drawLine(px, py, px, py + cellSize, gx % 10 === 0 ? 10 : (gx % 5 === 0 ? 5 : 1));
        drawLine(px + cellSize, py, px + cellSize, py + cellSize, (gx+1) % 10 === 0 ? 10 : ((gx+1) % 5 === 0 ? 5 : 1));
    }
  };

  // 坐标系转换
  const getGridCoordsFromEvent = (e) => {
    const canvas = superCanvasRef.current;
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

  // 画笔交互事件
  const handlePointerDown = (e) => {
    if (superEditTool === 'move' || !patternGrid) return;
    if (!e.isPrimary) return;
    if(e.cancelable) e.preventDefault();
    try { e.target.setPointerCapture(e.pointerId); } catch(err){}
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;
    const { gx, gy } = coords;

    if (gy >= 0 && gy < patternGrid.length && gx >= 0 && gx < patternGrid[0].length) {
       isDrawingRef.current = true;
       currentActionGridRef.current = patternGrid.map(row => [...row]); 

       const targetColorObj = superEditTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeDrawColor);
       if (currentActionGridRef.current[gy][gx]?.id !== targetColorObj?.id) {
           currentActionGridRef.current[gy][gx] = targetColorObj;
           drawCellOnCanvas(gx, gy, targetColorObj);
       }
    }
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || superEditTool === 'move' || !currentActionGridRef.current) return;
    if (!e.isPrimary) return;
    if(e.cancelable) e.preventDefault();
    const coords = getGridCoordsFromEvent(e);
    if (!coords) return;
    const { gx, gy } = coords;
    const grid = currentActionGridRef.current;
    
    if (gy >= 0 && gy < grid.length && gx >= 0 && gx < grid[0].length) {
       const targetColorObj = superEditTool === 'eraser' ? null : MARD_PALETTE.find(c => c.id === activeDrawColor);
       if (grid[gy][gx]?.id !== targetColorObj?.id) {
          grid[gy][gx] = targetColorObj;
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
        setPatternGrid([...finalGrid]); 
        setHistory(prev => [...prev, finalGrid].slice(-20)); 
    }
    currentActionGridRef.current = null;
  };

  const handleUndo = () => {
    if (history.length > 1) {
      const newHistory = history.slice(0, -1);
      setHistory(newHistory); 
      setPatternGrid(newHistory[newHistory.length - 1].map(row => [...row]));
    }
  };

  const activeColorObj = MARD_PALETTE.find(c => c.id === activeDrawColor);

  return (
    <div className="fixed inset-0 z-[3000] bg-slate-100 flex flex-col animate-in zoom-in-95 duration-200">
       <div className="h-14 md:h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3 md:px-6 shadow-sm z-10 shrink-0">
           <div className="flex items-center">
              <button onClick={onClose} className="p-2 mr-1 md:mr-3 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
                 <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
              </button>
              <span className="font-bold text-slate-800 text-sm md:text-base flex items-center">
                 <Sparkles className="w-4 h-4 mr-1.5 text-indigo-500" />精细编辑画板
              </span>
           </div>
           <div className="flex items-center gap-1 md:gap-2">
              <button onClick={handleUndo} disabled={history.length <= 1} className={`p-2 rounded-full transition-colors ${history.length > 1 ? 'text-slate-600 hover:bg-slate-100 hover:text-indigo-600' : 'text-slate-300 cursor-not-allowed'}`} title="撤销上一步">
                  <Undo className="w-5 h-5" />
              </button>
              <div className="w-px h-5 bg-slate-200 mx-1"></div>
              <button onClick={() => handleZoomOut({current: superCanvasRef.current})} className="p-2 rounded-full transition-colors text-slate-600 hover:bg-slate-100 hover:text-indigo-600" title="缩小">
                  <ZoomOut className="w-5 h-5" />
              </button>
              <button onClick={() => setZoomValue('fit')} className="text-xs font-bold text-indigo-600 w-10 text-center select-none hover:bg-indigo-50 py-1.5 rounded transition-colors" title="恢复自适应">
                  {zoomValue === 'fit' ? '适合' : `${Math.round(zoomValue * 100)}%`}
              </button>
              <button onClick={() => handleZoomIn({current: superCanvasRef.current})} className="p-2 rounded-full transition-colors text-slate-600 hover:bg-slate-100 hover:text-indigo-600" title="放大">
                  <ZoomIn className="w-5 h-5" />
              </button>
           </div>
       </div>

       <div ref={superScrollRef} className={`flex-1 relative min-h-0 bg-slate-100/80 overflow-auto ${zoomValue === 'fit' ? 'flex items-center justify-center p-4' : ''}`}>
          <div className={`min-w-full min-h-full ${zoomValue === 'fit' ? 'flex items-center justify-center' : 'inline-block p-10 md:p-16'}`}>
             <div 
                className={`relative bg-white shadow-2xl ring-1 ring-slate-900/5 origin-top-left mx-auto rounded-md ${zoomValue === 'fit' ? 'max-w-full max-h-full' : ''} ${!isPinching ? 'transition-transform duration-200 ease-out' : ''}`}
                style={zoomValue !== 'fit' ? { width: `${canvasPhysicalSize.w}px`, height: `${canvasPhysicalSize.h}px`, transform: `scale(${zoomValue})`, transformOrigin: '0 0' } : {}}
             >
                <canvas 
                  ref={superCanvasRef} 
                  className={`block rounded-md select-none shadow-sm ${superEditTool !== 'move' ? 'touch-none' : 'touch-auto'}`} 
                  style={{ 
                    imageRendering: 'pixelated', 
                    cursor: superEditTool === 'eraser' ? `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/></svg>') 0 24, auto` : (superEditTool === 'pen' ? `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="red" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>') 0 24, auto` : 'grab'),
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

       <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-slate-800/95 backdrop-blur-md rounded-full shadow-2xl p-2 flex items-center gap-1.5 md:gap-2 border border-slate-700 z-20 transition-all">
          <button 
             onClick={() => openColorPicker('paint')} 
             className="relative w-10 h-10 md:w-11 md:h-11 rounded-full border-[3px] shadow-inner flex items-center justify-center overflow-hidden hover:scale-105 transition-transform" 
             style={{backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1', borderColor: superEditTool === 'pen' ? '#fff' : 'rgba(255,255,255,0.2)'}}
             title="点击更换画笔颜色"
          >
             {activeColorObj ? (
                <span className="text-[10px] md:text-xs font-black mix-blend-difference text-white/80 drop-shadow-md">{activeDrawColor}</span>
             ) : (
                <Palette className="w-4 h-4 text-slate-500" />
             )}
          </button>
          
          <div className="w-px h-6 bg-slate-600 mx-1 md:mx-2"></div>
          
          <button onClick={() => setSuperEditTool('move')} className={`p-2.5 rounded-full transition-all ${superEditTool === 'move' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`} title="拖拽视图 (双指缩放)"><Hand className="w-5 h-5" /></button>
          <button onClick={() => { setSuperEditTool('pen'); if(!activeDrawColor && colorStats.length > 0) setActiveDrawColor(colorStats[0].id); }} className={`p-2.5 rounded-full transition-all ${superEditTool === 'pen' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`} title="画笔点涂 (换色)"><Pencil className="w-5 h-5" /></button>
          <button onClick={() => setSuperEditTool('eraser')} className={`p-2.5 rounded-full transition-all ${superEditTool === 'eraser' ? 'bg-rose-500 text-white shadow-md' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`} title="橡皮擦去像素"><Eraser className="w-5 h-5" /></button>
       </div>
    </div>
  );
};

export default SuperBoard;