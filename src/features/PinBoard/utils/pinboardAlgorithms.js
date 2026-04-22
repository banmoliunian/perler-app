import { MARD_PALETTE } from '../../../constants/colors';

// RGB 色差计算算法 (加权欧几里得距离)
export const colorDistance = (r1, g1, b1, r2, g2, b2) => {
    return Math.sqrt(2 * Math.pow(r1 - r2, 2) + 4 * Math.pow(g1 - g2, 2) + 3 * Math.pow(b1 - b2, 2));
};

export const getGridParams = (boardTL, boardBR, cols, rows) => {
    if (!cols || !rows) return null;
    return { totalCols: parseInt(cols), totalRows: parseInt(rows) };
};

export const extractColorsFromCanvas = (image, gridParams, legendData = []) => {
    return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);

        const { totalCols, totalRows } = gridParams;
        const cellW = image.naturalWidth / totalCols;
        const cellH = image.naturalHeight / totalRows;

        const fullPalette = (MARD_PALETTE && MARD_PALETTE.length > 0) ? MARD_PALETTE : [];

        // 1. 构建白名单
        let activePalette = fullPalette;
        if (legendData && legendData.length > 0) {
            const legendIds = legendData.map(l => l.id);
            const filtered = fullPalette.filter(color => legendIds.includes(color.id));
            if (filtered.length > 0) activePalette = filtered;
        }

        // 🚀 新增：用来存储所有格子的扁平数据，包含色差值，方便后续排序淘汰
        const flatCells = [];

        for (let r = 0; r < totalRows; r++) {
            for (let c = 0; c < totalCols; c++) {
                
                // 8 探针环绕采样
                const offsets = [
                    [0.2, 0.2], [0.5, 0.2], [0.8, 0.2],
                    [0.2, 0.5],             [0.8, 0.5],
                    [0.2, 0.8], [0.5, 0.8], [0.8, 0.8]
                ];
                
                const samples = offsets.map(([ox, oy]) => {
                    const x = Math.floor(c * cellW + cellW * ox);
                    const y = Math.floor(r * cellH + cellH * oy);
                    return ctx.getImageData(x, y, 1, 1).data;
                });

                const voteBox = {};
                let avgR = 0, avgG = 0, avgB = 0;

                samples.forEach(pixel => {
                    const [pr, pg, pb, pa] = pixel;
                    avgR += pr; avgG += pg; avgB += pb;

                    // 强透明度或高亮过滤
                    if (pa < 100 || ((pr + pg + pb) / 3 > 240)) {
                        voteBox['EMPTY'] = (voteBox['EMPTY'] || 0) + 1;
                        return;
                    }

                    let bestMatchId = 'UNKNOWN';
                    let minDistance = Infinity;

                    activePalette.forEach(color => {
                        if (!color.rgb) return;
                        const dist = colorDistance(pr, pg, pb, color.rgb[0], color.rgb[1], color.rgb[2]);
                        if (dist < minDistance) {
                            minDistance = dist;
                            bestMatchId = color.id;
                        }
                    });

                    // 极其离谱的色差直接阻断
                    if (minDistance > 120) voteBox['EMPTY'] = (voteBox['EMPTY'] || 0) + 1;
                    else voteBox[bestMatchId] = (voteBox[bestMatchId] || 0) + 1;
                });

                avgR /= 8; avgG /= 8; avgB /= 8;

                // 计票选出该格子的赢家
                let winnerId = 'EMPTY';
                let maxVotes = 0;
                Object.entries(voteBox).forEach(([id, votes]) => {
                    if (votes > maxVotes) { maxVotes = votes; winnerId = id; }
                });

                if (winnerId !== 'EMPTY' && maxVotes < 3) winnerId = 'EMPTY';

                // 🚀 计算这个格子最终决定颜色与“标准色”的色差
                let cellDist = 0;
                if (winnerId !== 'EMPTY') {
                    const stdColor = activePalette.find(p => p.id === winnerId);
                    if (stdColor && stdColor.rgb) {
                        cellDist = colorDistance(avgR, avgG, avgB, stdColor.rgb[0], stdColor.rgb[1], stdColor.rgb[2]);
                    }
                }

                // 暂存起来，等待大模型审判
                flatCells.push({ r, c, id: winnerId, dist: cellDist });
            }
        }

        // ==========================================
        // 🌟 终极防线：基于 AI 数量约束的“末位淘汰” 
        // ==========================================
        if (legendData && legendData.length > 0) {
            // 解析 AI 规定的数量
            const aiCountMap = {};
            legendData.forEach(l => { aiCountMap[l.id] = parseInt(l.count) || 0; });

            // 按色号对识别结果进行分组
            const groupedCells = {};
            flatCells.forEach(cell => {
                if (cell.id !== 'EMPTY') {
                    if (!groupedCells[cell.id]) groupedCells[cell.id] = [];
                    groupedCells[cell.id].push(cell);
                }
            });

            // 遍历每个被识别出来的颜色组，执行清洗
            Object.entries(groupedCells).forEach(([id, cells]) => {
                const aiTargetCount = aiCountMap[id];
                
                // 如果端侧识别出的数量，远远大于大模型规定的数量
                if (aiTargetCount !== undefined && cells.length > aiTargetCount) {
                    
                    // 给予 5% + 2颗 的容错空间，防止 AI 数错导致我们删除了真拼豆
                    const allowedCount = Math.floor(aiTargetCount * 1.05) + 2; 
                    
                    if (cells.length > allowedCount) {
                        // 🚀 核心：按色差从大到小排序 (排在前面的说明长得最不像这个颜色，极大概率是马赛克噪点)
                        cells.sort((a, b) => b.dist - a.dist);
                        const excessCount = cells.length - allowedCount;

                        for (let i = 0; i < excessCount; i++) {
                            // 阈值保护：只有色差大于 30 (肉眼能看出脏污) 才无情淘汰。
                            // 如果距离很小，说明是个完美匹配的拼豆，哪怕超过了 AI 数量也不删。
                            if (cells[i].dist > 30) {
                                cells[i].id = 'EMPTY';
                            }
                        }
                    }
                }
            });
        }

        // ==========================================
        // 最终数据重组与统计
        // ==========================================
        const newBoardData = Array.from({ length: totalRows }, () => Array(totalCols).fill('EMPTY'));
        const counts = {};

        flatCells.forEach(cell => {
            newBoardData[cell.r][cell.c] = cell.id;
            if (cell.id !== 'EMPTY') {
                counts[cell.id] = (counts[cell.id] || 0) + 1;
            }
        });

        const statsArray = Object.entries(counts).map(([id, count]) => {
            const colorDef = fullPalette.find(c => c.id === id); 
            return { id, count, rgb: colorDef ? colorDef.rgb : [128, 128, 128] };
        }).sort((a, b) => b.count - a.count);

        resolve({ newBoardData, statsArray });
    });
};