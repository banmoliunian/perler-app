import { useState, useEffect, useRef, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';

export const usePatternGenerator = () => {
  const [imageSrc, setImageSrc] = useState(null); 
  const originalImageRef = useRef(null); 
  const [patternGrid, setPatternGrid] = useState(null); 
  const [history, setHistory] = useState([]); 
  const [isProcessing, setIsProcessing] = useState(false); 
  
  const [beadWidth, setBeadWidth] = useState(52); 
  const [activePreset, setActivePreset] = useState('cartoon'); 
  
  const [colorLimit, setColorLimit] = useState(20); 
  const [contrast, setContrast] = useState(1.3); 
  const [saturation, setSaturation] = useState(1.4); 
  const [brightnessOffset, setBrightnessOffset] = useState(0); 
  const [ditherMode, setDitherMode] = useState('none'); 
  const [lineThreshold, setLineThreshold] = useState(15); 
  
  const [autoRemoveBg, setAutoRemoveBg] = useState(true); 
  const [excludedColors, setExcludedColors] = useState([]); 
  const [beadStats, setBeadStats] = useState({ width: 0, height: 0, total: 0 }); 
  const [colorStats, setColorStats] = useState([]); 

  const [editGrid, setEditGrid] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const [editHistoryIndex, setEditHistoryIndex] = useState(-1);
  const [zoomResetTrigger, setZoomResetTrigger] = useState(0);

  // === 🚀 核心改造 1：引入 Web Worker 实例 ===
  const workerRef = useRef(null);

  useEffect(() => {
    workerRef.current = new Worker(new URL('../workers/generator.worker.js', import.meta.url), { type: 'module' });
    workerRef.current.onmessage = (e) => {
        if (e.data.type === 'COMPLETE') {
            const { finalGrid } = e.data.payload;
            setPatternGrid(finalGrid);
            setHistory([finalGrid]);
            setIsProcessing(false);
        }
    };
    return () => {
        if (workerRef.current) workerRef.current.terminate();
    };
  }, []);

  const handlePresetClick = useCallback((preset) => {
    setActivePreset(preset);
    if (preset === 'cartoon') {
      setContrast(1.3); setSaturation(1.4); setBrightnessOffset(0); setColorLimit(20); setDitherMode('none'); setLineThreshold(15);
    } else if (preset === 'realistic') {
      setContrast(1.0); setSaturation(1.0); setBrightnessOffset(0); setColorLimit(60); setDitherMode('atkinson'); setLineThreshold(100); 
    } else if (preset === 'minimal') {
      setContrast(1.5); setSaturation(1.6); setBrightnessOffset(0); setColorLimit(12); setDitherMode('none'); setLineThreshold(25);
    }
  }, []);

  useEffect(() => {
    if (activePreset !== 'custom') {
      const isCartoon = contrast === 1.3 && saturation === 1.4 && brightnessOffset === 0 && colorLimit === 20 && ditherMode === 'none' && lineThreshold === 15;
      const isRealistic = contrast === 1.0 && saturation === 1.0 && brightnessOffset === 0 && colorLimit === 60 && ditherMode === 'atkinson' && lineThreshold === 100;
      const isMinimal = contrast === 1.5 && saturation === 1.6 && brightnessOffset === 0 && colorLimit === 12 && ditherMode === 'none' && lineThreshold === 25;
      if (!isCartoon && !isRealistic && !isMinimal) setActivePreset('custom');
    }
  }, [contrast, saturation, brightnessOffset, colorLimit, ditherMode, lineThreshold, activePreset]);

  const applyNewImage = useCallback((dataUrl) => {
    const img = new Image();
    img.onload = () => { originalImageRef.current = img; setImageSrc(dataUrl); }; 
    img.src = dataUrl;
  }, []);

  const generatePattern = useCallback(() => {
    if (!originalImageRef.current || !workerRef.current) return;
    setIsProcessing(true);
    
    // 让 Loading 动画有时间挂载显示
    requestAnimationFrame(() => {
      setTimeout(() => {
        const img = originalImageRef.current;
        const ratio = img.height / img.width;
        const beadHeight = Math.round(beadWidth * ratio);
        
        // 我们依然在主线程利用极其快速的原生 GPU 接口处理亮度/饱和度
        const hrCanvas = document.createElement('canvas');
        hrCanvas.width = img.width; hrCanvas.height = img.height;
        const hrCtx = hrCanvas.getContext('2d', { willReadFrequently: true });
        hrCtx.filter = `contrast(${contrast}) saturate(${saturation})`;
        hrCtx.drawImage(img, 0, 0);

        const hrData = hrCtx.getImageData(0, 0, img.width, img.height).data;
        const blockW = img.width / beadWidth;
        const blockH = img.height / beadHeight;
        const thresholdRatio = lineThreshold / 100;

        // 🚀 核心改造 2：将数据通过 Transferable Objects 高速传递给后台 Worker
        // (注：传递 hrData.buffer 时是“零拷贝”，瞬间完成，不会卡顿！)
        workerRef.current.postMessage({
            type: 'GENERATE',
            payload: {
                hrDataBuffer: hrData.buffer,
                imgWidth: img.width, imgHeight: img.height,
                beadWidth, beadHeight, blockW, blockH,
                ditherMode, thresholdRatio,
                colorLimit, autoRemoveBg, excludedColors,
                brightnessOffset
            }
        }, [hrData.buffer]);
        
      }, 50);
    });
  }, [beadWidth, autoRemoveBg, colorLimit, contrast, saturation, ditherMode, lineThreshold, brightnessOffset, excludedColors]);

  useEffect(() => {
    if (imageSrc) { generatePattern(); }
  }, [imageSrc, beadWidth, autoRemoveBg, colorLimit, contrast, saturation, ditherMode, lineThreshold, brightnessOffset, excludedColors, generatePattern]);

  useEffect(() => {
    if (!patternGrid || patternGrid.length === 0) return;
    const bHeight = patternGrid.length;
    const bWidth = patternGrid[0].length;
    let totalBeads = 0;
    const colorUsage = {};
    patternGrid.forEach(row => {
      row.forEach(color => {
        if (color) {
          if (!colorUsage[color.id]) colorUsage[color.id] = { ...color, count: 0 };
          colorUsage[color.id].count += 1;
          totalBeads++;
        }
      });
    });
    const statsArray = Object.values(colorUsage).sort((a, b) => b.count - a.count);
    setColorStats(statsArray);
    setBeadStats({ width: bWidth, height: bHeight, total: totalBeads });
  }, [patternGrid]);

  const applyGlobalColorReplace = useCallback((replaceFromId, replaceToId, showToast) => {
    if (!patternGrid) return showToast("⚠️ 请先生成图纸");
    if (!replaceFromId || !replaceToId) return showToast("⚠️ 请选择原色号和新色号");
    const targetColor = MARD_PALETTE.find(c => c.id === replaceToId);
    if (!targetColor) return showToast(`⚠️ 找不到目标色号: ${replaceToId}`);
    let count = 0;
    const newGrid = patternGrid.map(row => row.map(cell => {
      if (cell && cell.id === replaceFromId) { count++; return targetColor; }
      return cell;
    }));
    if (count === 0) return showToast(`⚠️ 图纸中没有找到色号 ${replaceFromId}`);
    setHistory(prev => [...prev, newGrid].slice(-20)); 
    setPatternGrid(newGrid);
    showToast(`✨ 成功将 ${count} 个 ${replaceFromId} 替换为 ${replaceToId}`);
    return true; 
  }, [patternGrid]);

  const undo = useCallback(() => {
    if (history.length > 1) {
      const newHistory = history.slice(0, -1);
      setHistory(newHistory); 
      setPatternGrid(newHistory[newHistory.length - 1].map(row => [...row]));
    }
  }, [history]);

  const triggerZoomReset = useCallback(() => setZoomResetTrigger(prev => prev + 1), []);
  const pushEditHistory = useCallback((newGrid) => {
    setEditHistory(prev => {
        const newHistory = prev.slice(0, editHistoryIndex + 1);
        newHistory.push(newGrid);
        if (newHistory.length > 30) newHistory.shift();
        return newHistory;
    });
    setEditHistoryIndex(prev => Math.min(prev + 1, 29));
  }, [editHistoryIndex]);

  const undoEdit = useCallback(() => {
    if (editHistoryIndex > 0) {
        setEditHistoryIndex(prev => prev - 1);
        setEditGrid(editHistory[editHistoryIndex - 1].map(row => [...row]));
    }
  }, [editHistory, editHistoryIndex]);

  const redoEdit = useCallback(() => {
    if (editHistoryIndex < editHistory.length - 1) {
        setEditHistoryIndex(prev => prev + 1);
        setEditGrid(editHistory[editHistoryIndex + 1].map(row => [...row]));
    }
  }, [editHistory, editHistoryIndex]);

  const fillEditArea = useCallback((startX, startY, targetColorObj) => {
    if (!editGrid || editGrid.length === 0) return;
    const h = editGrid.length; const w = editGrid[0].length;
    if (startX < 0 || startX >= w || startY < 0 || startY >= h) return;
    const targetId = targetColorObj ? targetColorObj.id : null;
    const originColor = editGrid[startY][startX];
    const originId = originColor ? originColor.id : null;
    if (originId === targetId) return;

    const newGrid = editGrid.map(row => [...row]);
    const queue = [[startX, startY]];
    let head = 0;
    const visited = new Uint8Array(w * h);
    visited[startY * w + startX] = 1;

    while (head < queue.length) {
        const [cx, cy] = queue[head++];
        newGrid[cy][cx] = targetColorObj;
        const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (let [dx, dy] of dirs) {
            const nx = cx + dx; const ny = cy + dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                if (!visited[ny * w + nx] && (newGrid[ny][nx] ? newGrid[ny][nx].id : null) === originId) {
                    visited[ny * w + nx] = 1; queue.push([nx, ny]);
                }
            }
        }
    }
    setEditGrid(newGrid); pushEditHistory(newGrid);
  }, [editGrid, pushEditHistory]);

  const applyStroke = useCallback((targetColorObj) => {
    if (!editGrid || editGrid.length === 0 || !targetColorObj) return;
    const h = editGrid.length; const w = editGrid[0].length;
    let hasChanges = false;
    const newGrid = editGrid.map(row => [...row]);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (editGrid[y][x] === null) {
                let hasColoredNeighbor = false;
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        const ny = y + dy, nx = x + dx;
                        if (ny >= 0 && ny < h && nx >= 0 && nx < w && editGrid[ny][nx] !== null) {
                            hasColoredNeighbor = true; break;
                        }
                    }
                    if (hasColoredNeighbor) break;
                }
                if (hasColoredNeighbor) { newGrid[y][x] = targetColorObj; hasChanges = true; }
            }
        }
    }
    if (hasChanges) { setEditGrid(newGrid); pushEditHistory(newGrid); }
  }, [editGrid, pushEditHistory]);
  
  const toggleMirror = useCallback(() => {
      if (!patternGrid || patternGrid.length === 0) return;
      const newGrid = patternGrid.map(row => [...row].reverse());
      setPatternGrid(newGrid);
      setHistory(prev => {
          const newHistory = [...prev, newGrid];
          if (newHistory.length > 30) newHistory.shift();
          return newHistory;
      });
  }, [patternGrid]);

  return {
    imageSrc, patternGrid, setPatternGrid, history, setHistory,
    isProcessing, beadStats, colorStats, beadWidth, setBeadWidth,
    activePreset, colorLimit, setColorLimit, 
    contrast, setContrast, saturation, setSaturation, 
    brightnessOffset, setBrightnessOffset, 
    ditherMode, setDitherMode,
    lineThreshold, setLineThreshold, 
    autoRemoveBg, setAutoRemoveBg, excludedColors, setExcludedColors,
    applyNewImage, handlePresetClick, applyGlobalColorReplace, undo, generatePattern,
    toggleMirror,
    editGrid, setEditGrid, editHistory, setEditHistory, editHistoryIndex, setEditHistoryIndex,
    pushEditHistory, undoEdit, redoEdit, fillEditArea, applyStroke, zoomResetTrigger, triggerZoomReset
  };
};