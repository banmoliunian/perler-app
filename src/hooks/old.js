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
  const [ditherMode, setDitherMode] = useState('none'); 
  const [antiAliasing, setAntiAliasing] = useState(true); 
  
  const [autoRemoveBg, setAutoRemoveBg] = useState(true); 
  const [excludedColors, setExcludedColors] = useState([]); 
  const [beadStats, setBeadStats] = useState({ width: 0, height: 0, total: 0 }); 
  const [colorStats, setColorStats] = useState([]); 

  const [editGrid, setEditGrid] = useState([]);
  const [editHistory, setEditHistory] = useState([]);
  const [editHistoryIndex, setEditHistoryIndex] = useState(-1);
  const [zoomResetTrigger, setZoomResetTrigger] = useState(0);

  // === 优化 1：重塑黄金默认值 (写实类回归本真) ===
  const handlePresetClick = useCallback((preset) => {
    setActivePreset(preset);
    if (preset === 'cartoon') {
      // 动漫：高对比高饱和，开启抗锯齿连贯线，关闭抖动。
      setContrast(1.3); setSaturation(1.4); setColorLimit(20); setDitherMode('none'); setAntiAliasing(true);
    } else if (preset === 'realistic') {
      // ✅ 写实：回归 1.0 (完全不增加对比度和饱和度)，保留真实质感
      setContrast(1.0); setSaturation(1.0); setColorLimit(60); setDitherMode('atkinson'); setAntiAliasing(true);
    } else if (preset === 'minimal') {
      setContrast(1.5); setSaturation(1.6); setColorLimit(12); setDitherMode('none'); setAntiAliasing(false);
    }
  }, []);

  useEffect(() => {
    if (activePreset !== 'custom') {
      const isCartoon = contrast === 1.3 && saturation === 1.4 && colorLimit === 20 && ditherMode === 'none' && antiAliasing === true;
      const isRealistic = contrast === 1.0 && saturation === 1.0 && colorLimit === 60 && ditherMode === 'atkinson' && antiAliasing === true;
      const isMinimal = contrast === 1.5 && saturation === 1.6 && colorLimit === 12 && ditherMode === 'none' && antiAliasing === false;
      if (!isCartoon && !isRealistic && !isMinimal) setActivePreset('custom');
    }
  }, [contrast, saturation, colorLimit, ditherMode, antiAliasing, activePreset]);

  const applyNewImage = useCallback((dataUrl) => {
    const img = new Image();
    img.onload = () => { originalImageRef.current = img; setImageSrc(dataUrl); }; 
    img.src = dataUrl;
  }, []);

  const generatePattern = useCallback(() => {
    if (!originalImageRef.current) return;
    setIsProcessing(true);
    
    setTimeout(() => {
      const img = originalImageRef.current;
      const ratio = img.height / img.width;
      const beadHeight = Math.round(beadWidth * ratio);
      
      const hrCanvas = document.createElement('canvas');
      hrCanvas.width = img.width; hrCanvas.height = img.height;
      const hrCtx = hrCanvas.getContext('2d');
      hrCtx.filter = `contrast(${contrast}) saturate(${saturation})`;
      hrCtx.drawImage(img, 0, 0);

      const lrCanvas = document.createElement('canvas');
      lrCanvas.width = beadWidth; lrCanvas.height = beadHeight;
      const lrCtx = lrCanvas.getContext('2d', { willReadFrequently: true });
      
      lrCtx.imageSmoothingEnabled = antiAliasing; 
      if (antiAliasing) lrCtx.imageSmoothingQuality = 'high'; 
      lrCtx.drawImage(hrCanvas, 0, 0, beadWidth, beadHeight);

      const lrData = lrCtx.getImageData(0, 0, beadWidth, beadHeight).data;

      const rawGrid = [];
      const allValidLabColors = []; 
      const basePalette = PALETTE_WITH_LAB.filter(c => !excludedColors.includes(c.id));
      if (basePalette.length === 0) basePalette.push(PALETTE_WITH_LAB[0]);

      for(let y=0; y<beadHeight; y++) {
        let row = [];
        for(let x=0; x<beadWidth; x++) {
          const idx = (y * beadWidth + x) * 4;
          const r = lrData[idx], g = lrData[idx+1], b = lrData[idx+2], a = lrData[idx+3];
          
          if(a >= 50) { 
            const currentLab = rgbToLab([r, g, b]);
            allValidLabColors.push(currentLab);
            row.push({ rawRGB: [r,g,b], lab: currentLab });
          } else {
            row.push(null);
          }
        }
        rawGrid.push(row);
      }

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

      // === Step 5: 终极映射 (黑洞引力吸附算法) ===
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
          
          const currentLab = rgbToLab([r, g, b]);
          // 计算当前像素的亮度 (0-255)
          const lumaP = 0.299 * r + 0.587 * g + 0.114 * b;
          
          let minDistance = Infinity; let finalColor = restrictedPalette[0];
          
          for (let color of restrictedPalette) {
            let dist = colorDistanceCIEDE2000(currentLab, color.lab);
            
            // 🚀 核心黑科技：亮度黑洞引力引力机制 🚀
            if (ditherMode === 'none' && lumaP < 120) {
               // 检查目标调色板里的颜色是不是“暗色（线稿颜色）” (LAB亮度小于 50)
               // 方案 B 核心：给深色拼豆加上强大的“重力”权重。
               if (color.lab[0] < 50) {
                   // 【吸附】：如果当前像素是抗锯齿产生的深灰边缘(lumaP<120)，直接把到深色豆子的色差距离缩小为原本的 20%！
                   // 强行把烦人的灰色抗锯齿边缘像素吸成连续、乌黑、通透的纯赛璐璐风格线条！
                   dist = dist * 0.2; 
               }
            }
            
            if (dist < minDistance) { minDistance = dist; finalColor = color; }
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
  }, [beadWidth, autoRemoveBg, colorLimit, contrast, saturation, ditherMode, antiAliasing, excludedColors]);

  useEffect(() => {
    if (imageSrc) { generatePattern(); }
  }, [imageSrc, beadWidth, autoRemoveBg, colorLimit, contrast, saturation, ditherMode, antiAliasing, excludedColors, generatePattern]);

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

  return {
    imageSrc, patternGrid, setPatternGrid, history, setHistory,
    isProcessing, beadStats, colorStats, beadWidth, setBeadWidth,
    activePreset, colorLimit, setColorLimit, 
    contrast, setContrast, saturation, setSaturation, 
    ditherMode, setDitherMode,
    antiAliasing, setAntiAliasing,
    autoRemoveBg, setAutoRemoveBg, excludedColors, setExcludedColors,
    applyNewImage, handlePresetClick, applyGlobalColorReplace, undo, generatePattern,
    editGrid, setEditGrid, editHistory, setEditHistory, editHistoryIndex, setEditHistoryIndex,
    pushEditHistory, undoEdit, redoEdit, fillEditArea, applyStroke, zoomResetTrigger, triggerZoomReset
  };
};