import { useState, useEffect, useRef, useCallback } from 'react';
import { MARD_PALETTE } from '../constants/colors';
import { rgbToLab, colorDistanceCIEDE2000, extractPaletteKMeans, PALETTE_WITH_LAB } from '../utils/colorUtils';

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
    if (!originalImageRef.current) return;
    setIsProcessing(true);
    
    // 使用 requestAnimationFrame 确保 Loading 动画能渲染出来
    requestAnimationFrame(() => {
      setTimeout(() => {
        const img = originalImageRef.current;
        const ratio = img.height / img.width;
        const beadHeight = Math.round(beadWidth * ratio);
        
        const hrCanvas = document.createElement('canvas');
        hrCanvas.width = img.width; hrCanvas.height = img.height;
        const hrCtx = hrCanvas.getContext('2d', { willReadFrequently: true });
        hrCtx.filter = `contrast(${contrast}) saturate(${saturation})`;
        hrCtx.drawImage(img, 0, 0);

        const hrData = hrCtx.getImageData(0, 0, img.width, img.height).data;
        const blockW = img.width / beadWidth;
        const blockH = img.height / beadHeight;

        const rawGrid = [];
        const allValidLabColors = []; 
        const basePalette = PALETTE_WITH_LAB.filter(c => !excludedColors.includes(c.id));
        if (basePalette.length === 0) basePalette.push(PALETTE_WITH_LAB[0]);

        const thresholdRatio = lineThreshold / 100;

        // Step 2: 智能网格降采样
        for(let y=0; y<beadHeight; y++) {
          let row = [];
          for(let x=0; x<beadWidth; x++) {
            const startX = Math.floor(x * blockW), startY = Math.floor(y * blockH);
            const endX = Math.floor((x+1) * blockW), endY = Math.floor((y+1) * blockH);
            
            let rSum = 0, gSum = 0, bSum = 0, validCount = 0;
            let darkR = 0, darkG = 0, darkB = 0, darkCount = 0;
            const colorVotes = new Map(); 

            for(let py=startY; py<endY; py++) {
              for(let px=startX; px<endX; px++) {
                const idx = (py * img.width + px) * 4;
                const pr = hrData[idx], pg = hrData[idx+1], pb = hrData[idx+2], pa = hrData[idx+3];
                
                if (pa < 50) continue; 
                validCount++;
                rSum += pr; gSum += pg; bSum += pb;
                
                const luma = 0.299 * pr + 0.587 * pg + 0.114 * pb;
                if (luma < 60) {
                    darkR += pr; darkG += pg; darkB += pb;
                    darkCount++;
                }

                const qR = pr & 0xF8, qG = pg & 0xF8, qB = pb & 0xF8;
                const key = (qR << 16) | (qG << 8) | qB;
                if (!colorVotes.has(key)) colorVotes.set(key, { r: 0, g: 0, b: 0, count: 0 });
                const bucket = colorVotes.get(key);
                bucket.r += pr; bucket.g += pg; bucket.b += pb; bucket.count++;
              }
            }
            
            if(validCount > 0) {
              let finalR, finalG, finalB;
              if (ditherMode === 'none') {
                  if (darkCount / validCount >= thresholdRatio) {
                      finalR = darkR / darkCount; finalG = darkG / darkCount; finalB = darkB / darkCount;
                  } else {
                      let maxCount = -1; let winningBucket = null;
                      for (let bucket of colorVotes.values()) {
                          if (bucket.count > maxCount) { maxCount = bucket.count; winningBucket = bucket; }
                      }
                      finalR = winningBucket.r / winningBucket.count;
                      finalG = winningBucket.g / winningBucket.count;
                      finalB = winningBucket.b / winningBucket.count;
                  }
              } else {
                  finalR = rSum / validCount; finalG = gSum / validCount; finalB = bSum / validCount;
              }

              const currentLab = rgbToLab([finalR, finalG, finalB]);
              allValidLabColors.push(currentLab);
              row.push({ rawRGB: [finalR, finalG, finalB], lab: currentLab });
            } else {
              row.push(null);
            }
          }
          rawGrid.push(row);
        }

        // Step 3: K-Means 聚类
        let restrictedPalette = basePalette;
        if (colorLimit > 0 && allValidLabColors.length > 0) {
            const targetK = Math.min(colorLimit, allValidLabColors.length);
            const centroidsLab = extractPaletteKMeans(allValidLabColors, targetK, 15); 
            
            const allowedIds = new Set();
            allowedIds.add('H1'); allowedIds.add('H7'); 
            
            centroidsLab.forEach(centroid => {
                let minDistance = Infinity; let closestColor = basePalette[0];
                for (let color of basePalette) {
                    const dist = colorDistanceCIEDE2000(centroid, color.lab);
                    if (dist < minDistance) { minDistance = dist; closestColor = color; }
                }
                allowedIds.add(closestColor.id);
            });
            restrictedPalette = basePalette.filter(c => allowedIds.has(c.id));
        }

        // Step 4: 自动去背
        if (autoRemoveBg && rawGrid[0] && rawGrid[0][0]) {
          const bgLab = rawGrid[0][0].lab;
          let minDist = Infinity; let bgMapped = restrictedPalette[0];
          for (let c of restrictedPalette) {
              const d = colorDistanceCIEDE2000(bgLab, c.lab);
              if (d < minDist) { minDist = d; bgMapped = c; }
          }
          const bgId = bgMapped.id;

          const stack = [[0, 0], [beadWidth-1, 0], [0, beadHeight-1], [beadWidth-1, beadHeight-1]];
          while(stack.length > 0) {
            const [cx, cy] = stack.pop();
            if (rawGrid[cy][cx]) {
                const currentLab = rawGrid[cy][cx].lab;
                let mDist = Infinity; let cMapped = restrictedPalette[0];
                for (let c of restrictedPalette) {
                    const d = colorDistanceCIEDE2000(currentLab, c.lab);
                    if (d < mDist) { mDist = d; cMapped = c; }
                }
                if (cMapped.id === bgId) {
                    rawGrid[cy][cx] = null;
                    if (cx + 1 < beadWidth) stack.push([cx + 1, cy]);
                    if (cx - 1 >= 0) stack.push([cx - 1, cy]);
                    if (cy + 1 < beadHeight) stack.push([cx, cy + 1]);
                    if (cy - 1 >= 0) stack.push([cx, cy - 1]);
                }
            }
          }
        }

        // === Step 5: 常规精准映射 + 亮度偏移 ===
        const finalGrid = [];
        const errorGrid = Array(beadHeight).fill(0).map(() => Array(beadWidth).fill(0).map(() => [0,0,0]));

        // 🚀 核心优化：构建颜色匹配缓存 (Look-Up Table) 🚀
        const colorMatchCache = new Map();

        for (let y = 0; y < beadHeight; y++) {
          const row = [];
          for (let x = 0; x < beadWidth; x++) {
            const cell = rawGrid[y][x];
            if (!cell) { row.push(null); continue; }

            let r = cell.rawRGB[0] + errorGrid[y][x][0];
            let g = cell.rawRGB[1] + errorGrid[y][x][1];
            let b = cell.rawRGB[2] + errorGrid[y][x][2];
            
            // 🚀 将浮点颜色限制在 0-255 并取整，方便生成唯一的缓存 Key
            r = Math.max(0, Math.min(255, Math.round(r)));
            g = Math.max(0, Math.min(255, Math.round(g)));
            b = Math.max(0, Math.min(255, Math.round(b)));

            // 使用位运算生成极速缓存 Key (类似 16777215)
            const cacheKey = (r << 16) | (g << 8) | b;
            
            let finalColor;

            // 🚀 如果这个颜色之前计算过，直接秒出结果，省去 150 次复杂的色差计算！
            if (colorMatchCache.has(cacheKey)) {
                finalColor = colorMatchCache.get(cacheKey);
            } else {
                const currentLab = rgbToLab([r, g, b]);
                if (brightnessOffset !== 0) {
                    currentLab[0] = Math.max(0, Math.min(100, currentLab[0] + brightnessOffset));
                }
                
                let minDistance = Infinity; 
                finalColor = restrictedPalette[0];
                for (let color of restrictedPalette) {
                  let dist = colorDistanceCIEDE2000(currentLab, color.lab);
                  if (dist < minDistance) { minDistance = dist; finalColor = color; }
                }
                
                // 算完立刻存入缓存
                colorMatchCache.set(cacheKey, finalColor);
            }
            
            row.push(finalColor);

            if (ditherMode === 'atkinson') {
              const errR = r - finalColor.rgb[0], errG = g - finalColor.rgb[1], errB = b - finalColor.rgb[2];
              const distribute = (ox, oy) => {
                if (ox >= 0 && ox < beadWidth && oy >= 0 && oy < beadHeight) {
                  errorGrid[oy][ox][0] += errR * 0.125; errorGrid[oy][ox][1] += errG * 0.125; errorGrid[oy][ox][2] += errB * 0.125;
                }
              };
              distribute(x + 1, y); distribute(x + 2, y); distribute(x - 1, y + 1); 
              distribute(x, y + 1); distribute(x + 1, y + 1); distribute(x, y + 2);
            }
          }
          finalGrid.push(row);
        }

        setPatternGrid(finalGrid);
        setHistory([finalGrid]);
        setIsProcessing(false);
        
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