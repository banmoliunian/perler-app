import { MARD_PALETTE } from '../constants/colors';
import { rgbToLab, colorDistanceCIEDE2000, extractPaletteKMeans, PALETTE_WITH_LAB } from '../utils/colorUtils';

self.onmessage = (e) => {
    const { type, payload } = e.data;
    
    if (type === 'GENERATE') {
        const {
            hrDataBuffer, imgWidth, imgHeight,
            beadWidth, beadHeight, blockW, blockH,
            ditherMode, thresholdRatio,
            colorLimit, autoRemoveBg, excludedColors,
            brightnessOffset
        } = payload;

        // 接收通过零拷贝传过来的 ArrayBuffer，极速重组数据
        const hrData = new Uint8ClampedArray(hrDataBuffer);
        
        const rawGrid = [];
        const allValidLabColors = []; 
        const basePalette = PALETTE_WITH_LAB.filter(c => !excludedColors.includes(c.id));
        if (basePalette.length === 0) basePalette.push(PALETTE_WITH_LAB[0]);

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
                        const idx = (py * imgWidth + px) * 4;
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
            allowedIds.add('H1'); allowedIds.add('H7'); // 强制保留黑白两极色
            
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

        // Step 5: 常规精准映射 + LUT记忆缓存 + 亮度偏移
        const finalGrid = [];
        const errorGrid = Array(beadHeight).fill(0).map(() => Array(beadWidth).fill(0).map(() => [0,0,0]));
        const colorMatchCache = new Map();

        for (let y = 0; y < beadHeight; y++) {
            const row = [];
            for (let x = 0; x < beadWidth; x++) {
                const cell = rawGrid[y][x];
                if (!cell) { row.push(null); continue; }

                let r = cell.rawRGB[0] + errorGrid[y][x][0];
                let g = cell.rawRGB[1] + errorGrid[y][x][1];
                let b = cell.rawRGB[2] + errorGrid[y][x][2];
                
                r = Math.max(0, Math.min(255, Math.round(r)));
                g = Math.max(0, Math.min(255, Math.round(g)));
                b = Math.max(0, Math.min(255, Math.round(b)));

                const cacheKey = (r << 16) | (g << 8) | b;
                let finalColor;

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

        self.postMessage({ type: 'COMPLETE', payload: { finalGrid } });
    }
};