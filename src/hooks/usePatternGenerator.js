import { useState, useEffect, useRef, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';
import { rgbToLab, colorDistanceLab, PALETTE_WITH_LAB } from '../utils/colorUtils';

export const usePatternGenerator = () => {
  // ================= 1. 核心图像与画布状态 =================
  const [imageSrc, setImageSrc] = useState(null); 
  const originalImageRef = useRef(null); 
  const [patternGrid, setPatternGrid] = useState(null); 
  const [history, setHistory] = useState([]); 
  const [isProcessing, setIsProcessing] = useState(false); 
  
  // ================= 2. 算法控制参数 =================
  const [beadWidth, setBeadWidth] = useState(52); 
  const [activePreset, setActivePreset] = useState('cartoon'); 
  const [colorLimit, setColorLimit] = useState(25); 
  const [noiseThreshold, setNoiseThreshold] = useState(1.0); 
  const [edgeEnhance, setEdgeEnhance] = useState(true); 
  const [despeckle, setDespeckle] = useState(true); 
  const [ditherMode, setDitherMode] = useState('none'); 
  const [autoRemoveBg, setAutoRemoveBg] = useState(true); 
  const [excludedColors, setExcludedColors] = useState([]); 

  // ================= 3. 统计状态 =================
  const [beadStats, setBeadStats] = useState({ width: 0, height: 0, total: 0 }); 
  const [colorStats, setColorStats] = useState([]); 

  // ================= 4. 重点新增：超级画板(精细编辑) 专属独立状态 =================
  const [editGrid, setEditGrid] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const [editHistoryIndex, setEditHistoryIndex] = useState(-1);
  const [zoomResetTrigger, setZoomResetTrigger] = useState(0);

  // 处理预设点击
  const handlePresetClick = useCallback((preset) => {
    setActivePreset(preset);
    if (preset === 'cartoon') {
      setEdgeEnhance(true); setColorLimit(25); setNoiseThreshold(1.5); setDespeckle(true); setDitherMode('none');
    } else if (preset === 'realistic') {
      setEdgeEnhance(false); setColorLimit(60); setNoiseThreshold(0); setDespeckle(false); setDitherMode('atkinson');
    } else if (preset === 'minimal') {
      setEdgeEnhance(true); setColorLimit(12); setNoiseThreshold(3.0); setDespeckle(true); setDitherMode('none');
    }
  }, []);

  useEffect(() => {
    if (activePreset !== 'custom') {
      const isCartoon = edgeEnhance === true && colorLimit === 25 && noiseThreshold === 1.5 && despeckle === true && ditherMode === 'none';
      const isRealistic = edgeEnhance === false && colorLimit === 60 && noiseThreshold === 0 && despeckle === false && ditherMode === 'atkinson';
      const isMinimal = edgeEnhance === true && colorLimit === 12 && noiseThreshold === 3.0 && despeckle === true && ditherMode === 'none';
      if (!isCartoon && !isRealistic && !isMinimal) setActivePreset('custom');
    }
  }, [edgeEnhance, colorLimit, noiseThreshold, despeckle, ditherMode, activePreset]);

  const applyNewImage = useCallback((dataUrl) => {
    const img = new Image();
    img.onload = () => { 
      originalImageRef.current = img; 
      setImageSrc(dataUrl); 
    }; 
    img.src = dataUrl;
  }, []);

  // ================= 5. 核心转换算法 (生成图纸) =================
  const generatePattern = useCallback(() => {
    if (!originalImageRef.current) return;
    setIsProcessing(true);
    
    setTimeout(() => {
      const img = originalImageRef.current;
      const ratio = img.height / img.width;
      const beadHeight = Math.round(beadWidth * ratio);
      
      const hrCanvas = document.createElement('canvas');
      hrCanvas.width = img.width;
      hrCanvas.height = img.height;
      const hrCtx = hrCanvas.getContext('2d', { willReadFrequently: true });
      hrCtx.imageSmoothingEnabled = true; 
      
      if (edgeEnhance) { hrCtx.filter = 'contrast(130%) saturate(120%)'; }
      hrCtx.drawImage(img, 0, 0);
      hrCtx.filter = 'none';
      
      const hrData = hrCtx.getImageData(0, 0, img.width, img.height).data;
      const blockW = img.width / beadWidth;
      const blockH = img.height / beadHeight;

      const rawGrid = [];
      let totalValidPixels = 0;
      const initialColorCounts = {};

      const basePalette = PALETTE_WITH_LAB.filter(c => !excludedColors.includes(c.id));
      if (basePalette.length === 0) basePalette.push(PALETTE_WITH_LAB[0]);

      for(let y=0; y<beadHeight; y++) {
        let row = [];
        for(let x=0; x<beadWidth; x++) {
          let startX = Math.floor(x * blockW);
          let startY = Math.floor(y * blockH);
          let endX = Math.floor((x+1) * blockW);
          let endY = Math.floor((y+1) * blockH);
          let r=0, g=0, b=0, a=0, count=0;
          
          for(let py=startY; py<endY; py++) {
            for(let px=startX; px<endX; px++) {
              let idx = (py * img.width + px) * 4;
              r += hrData[idx]; g+= hrData[idx+1]; b+= hrData[idx+2]; a+= hrData[idx+3];
              count++;
            }
          }
          
          if(count > 0 && (a/count) >= 50) {
            r/=count; g/=count; b/=count;
            totalValidPixels++;
            
            const currentLab = rgbToLab([r, g, b]);
            let minDistance = Infinity; let closestColor = basePalette[0];
            for (let color of basePalette) {
              const dist = colorDistanceLab(currentLab, color.lab);
              if (dist < minDistance) { minDistance = dist; closestColor = color; }
            }
            row.push({ rawRGB: [r,g,b], mapped: closestColor });
            initialColorCounts[closestColor.id] = (initialColorCounts[closestColor.id] || 0) + 1;
          } else {
            row.push(null);
          }
        }
        rawGrid.push(row);
      }

      if (autoRemoveBg && rawGrid[0] && rawGrid[0][0]) {
        const bgId = rawGrid[0][0].mapped.id;
        const stack = [[0, 0], [beadWidth-1, 0], [0, beadHeight-1], [beadWidth-1, beadHeight-1]];
        while(stack.length > 0) {
          const [cx, cy] = stack.pop();
          if (rawGrid[cy][cx] && rawGrid[cy][cx].mapped.id === bgId) {
            rawGrid[cy][cx] = null;
            if (cx + 1 < beadWidth) stack.push([cx + 1, cy]);
            if (cx - 1 >= 0) stack.push([cx - 1, cy]);
            if (cy + 1 < beadHeight) stack.push([cx, cy + 1]);
            if (cy - 1 >= 0) stack.push([cx, cy - 1]);
          }
        }
      }

      let restrictedPalette = basePalette;
      if (colorLimit > 0 || noiseThreshold > 0) {
        const minPixelCount = totalValidPixels * (noiseThreshold / 100);
        const sortedColors = Object.entries(initialColorCounts).sort((a, b) => b[1] - a[1]);
        const allowedIds = new Set();
        let currentCount = 0;
        for (const [cId, count] of sortedColors) {
          if (colorLimit > 0 && currentCount >= colorLimit) break;
          if (count < minPixelCount && cId !== 'H1' && cId !== 'H7') continue;
          allowedIds.add(cId);
          currentCount++;
        }
        if (allowedIds.size === 0 && sortedColors.length > 0) allowedIds.add(sortedColors[0][0]);
        restrictedPalette = basePalette.filter(c => allowedIds.has(c.id));
      }

      const finalGrid = [];
      const errorGrid = Array(beadHeight).fill(0).map(() => Array(beadWidth).fill(0).map(() => [0,0,0]));

      for (let y = 0; y < beadHeight; y++) {
        const row = [];
        for (let x = 0; x < beadWidth; x++) {
          const cell = rawGrid[y][x];
          if (!cell) { row.push(null); continue; }

          let r = cell.rawRGB[0] + errorGrid[y][x][0];
          let g = cell.rawRGB[1] + errorGrid[y][x][1];
          let b = cell.rawRGB[2] + errorGrid[y][x][2];

          let finalColor = cell.mapped;
          if (!restrictedPalette.find(c => c.id === finalColor.id)) {
            const currentLab = rgbToLab([r, g, b]);
            let minDistance = Infinity; finalColor = restrictedPalette[0];
            for (let color of restrictedPalette) {
              const dist = colorDistanceLab(currentLab, color.lab);
              if (dist < minDistance) { minDistance = dist; finalColor = color; }
            }
          }
          
          row.push(finalColor);
          if (ditherMode === 'atkinson') {
            const errR = r - finalColor.rgb[0], errG = g - finalColor.rgb[1], errB = b - finalColor.rgb[2];
            const distribute = (ox, oy) => {
              if (ox >= 0 && ox < beadWidth && oy >= 0 && oy < beadHeight) {
                errorGrid[oy][ox][0] += errR * 0.125;
                errorGrid[oy][ox][1] += errG * 0.125;
                errorGrid[oy][ox][2] += errB * 0.125;
              }
            };
            distribute(x + 1, y); distribute(x + 2, y); distribute(x - 1, y + 1); 
            distribute(x, y + 1); distribute(x + 1, y + 1); distribute(x, y + 2);
          }
        }
        finalGrid.push(row);
      }

      if (despeckle) {
        for (let pass = 0; pass < 2; pass++) {
          const tempGrid = finalGrid.map(row => [...row]);
          for (let y = 0; y < beadHeight; y++) {
            for (let x = 0; x < beadWidth; x++) {
              const current = tempGrid[y][x];
              if (!current) continue;
              
              const counts = {}; let maxCount = 0; let maxColor = null; let sameColorCount = 0;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const ny = y + dy, nx = x + dx;
                  if (ny >= 0 && ny < beadHeight && nx >= 0 && nx < beadWidth) {
                    const neighbor = tempGrid[ny][nx];
                    if (neighbor) {
                      if (neighbor.id === current.id) sameColorCount++;
                      counts[neighbor.id] = (counts[neighbor.id] || 0) + 1;
                      if (counts[neighbor.id] > maxCount) {
                        maxCount = counts[neighbor.id]; maxColor = neighbor;
                      }
                    }
                  }
                }
              }
              if (sameColorCount <= 1 && maxColor && maxCount >= 3) {
                finalGrid[y][x] = maxColor;
              }
            }
          }
        }
      }

      setPatternGrid(finalGrid);
      setHistory([finalGrid]);
      setIsProcessing(false);
      
    }, 50);
  }, [beadWidth, autoRemoveBg, colorLimit, noiseThreshold, edgeEnhance, despeckle, ditherMode, excludedColors]);

  useEffect(() => {
    if (imageSrc) { generatePattern(); }
  }, [imageSrc, beadWidth, autoRemoveBg, colorLimit, noiseThreshold, edgeEnhance, despeckle, ditherMode, excludedColors, generatePattern]);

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
    if (!targetColor) return showToast(`⚠️ 找不到目标色号: ${replaceToId}，请核对`);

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

  // ================= 6. 超级画板专属 (精细编辑) 方法 =================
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
                if (!visited[ny * w + nx]) {
                    const neighborColor = newGrid[ny][nx];
                    const neighborId = neighborColor ? neighborColor.id : null;
                    if (neighborId === originId) {
                        visited[ny * w + nx] = 1; queue.push([nx, ny]);
                    }
                }
            }
        }
    }
    setEditGrid(newGrid); pushEditHistory(newGrid);
  }, [editGrid, pushEditHistory]);

  const applyStroke = useCallback((targetColorObj) => {
    if (!editGrid || editGrid.length === 0 || !targetColorObj) return;
    const h = editGrid.length;
    const w = editGrid[0].length;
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
                        if (ny >= 0 && ny < h && nx >= 0 && nx < w) {
                            if (editGrid[ny][nx] !== null) {
                                hasColoredNeighbor = true;
                                break;
                            }
                        }
                    }
                    if (hasColoredNeighbor) break;
                }
                if (hasColoredNeighbor) {
                    newGrid[y][x] = targetColorObj;
                    hasChanges = true;
                }
            }
        }
    }
    if (hasChanges) {
        setEditGrid(newGrid);
        pushEditHistory(newGrid);
    }
  }, [editGrid, pushEditHistory]);

  // ================= 7. 统一返回暴露 =================
  return {
    imageSrc, patternGrid, setPatternGrid,
    history, setHistory,
    isProcessing, beadStats, colorStats,
    
    beadWidth, setBeadWidth,
    activePreset,
    colorLimit, setColorLimit,
    noiseThreshold, setNoiseThreshold,
    edgeEnhance, setEdgeEnhance,
    despeckle, setDespeckle,
    ditherMode, setDitherMode,
    autoRemoveBg, setAutoRemoveBg,
    excludedColors, setExcludedColors,
    
    applyNewImage, handlePresetClick,
    applyGlobalColorReplace, undo, generatePattern,

    // 以下全部都是超级画板所需的专属变量与方法
    editGrid, setEditGrid,
    editHistory, setEditHistory,
    editHistoryIndex, setEditHistoryIndex,
    pushEditHistory, undoEdit, redoEdit,
    fillEditArea, applyStroke,
    zoomResetTrigger, triggerZoomReset
  };
};