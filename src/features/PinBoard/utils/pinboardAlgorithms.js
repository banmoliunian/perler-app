import { MARD_PALETTE } from '../../../constants/colors';

// RGB 色差计算算法 (加权欧几里得距离，更符合人眼视觉)
export const colorDistance = (r1, g1, b1, r2, g2, b2) => {
    return Math.sqrt(2 * Math.pow(r1 - r2, 2) + 4 * Math.pow(g1 - g2, 2) + 3 * Math.pow(b1 - b2, 2));
};

// 接收用户输入的绝对长宽
export const getGridParams = (boardTL, boardBR, cols, rows) => {
    if (!cols || !rows) return null;
    return { totalCols: parseInt(cols), totalRows: parseInt(rows) };
};

// 🚀 核心升级：带有强力抗噪与防伪的提取引擎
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

        const newBoardData = [];
        const counts = {};
        const fullPalette = (MARD_PALETTE && MARD_PALETTE.length > 0) ? MARD_PALETTE : [];

        // 动态构建“白名单调色板”
        let activePalette = fullPalette;
        if (legendData && legendData.length > 0) {
            const legendIds = legendData.map(l => l.id);
            const filtered = fullPalette.filter(color => legendIds.includes(color.id));
            if (filtered.length > 0) {
                activePalette = filtered;
            }
        }

        for (let r = 0; r < totalRows; r++) {
            const row = [];
            for (let c = 0; c < totalCols; c++) {
                
                // 环绕型 8 探针采样（避开中心色号文字）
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

                // 🚀 多维噪点隔离过滤
                samples.forEach(pixel => {
                    const [pr, pg, pb, pa] = pixel;

                    // 1. 透明度防线：如果是带 Alpha 通道的镂空背景，直接判定为空
                    if (pa < 100) {
                        voteBox['EMPTY'] = (voteBox['EMPTY'] || 0) + 1;
                        return;
                    }

                    // 2. 亮度防线：放宽到 235，过滤掉绝大部分白纸背景和高光反射
                    const brightness = (pr + pg + pb) / 3;
                    if (brightness > 235) {
                        voteBox['EMPTY'] = (voteBox['EMPTY'] || 0) + 1;
                        return;
                    }

                    let bestMatchId = 'UNKNOWN';
                    let minDistance = Infinity;

                    // 只在白名单里找
                    activePalette.forEach(color => {
                        if (!color.rgb) return;
                        const dist = colorDistance(pr, pg, pb, color.rgb[0], color.rgb[1], color.rgb[2]);
                        if (dist < minDistance) {
                            minDistance = dist;
                            bestMatchId = color.id;
                        }
                    });

                    // 3. 色差阈值防线 (专门对付马赛克和深色网格线)
                    // 距离 > 120 意味着肉眼可见的极大色差。
                    // 比如探针踩到了浅灰色的透明马赛克，而你的白名单里根本没有灰色，它就会被拦截。
                    if (minDistance > 120) {
                        voteBox['EMPTY'] = (voteBox['EMPTY'] || 0) + 1;
                    } else {
                        voteBox[bestMatchId] = (voteBox[bestMatchId] || 0) + 1;
                    }
                });

                // 4. 计票阶段：选出这 8 个探针中得票最高的颜色
                let winnerId = 'EMPTY';
                let maxVotes = 0;
                Object.entries(voteBox).forEach(([id, votes]) => {
                    if (votes > maxVotes) {
                        maxVotes = votes;
                        winnerId = id;
                    }
                });

                // 5. 混乱防抖机制：如果一个格子里颜色极其杂乱（比如同时踩到了黑网格、灰底、白字），
                // 连得票最多的颜色都没达到 3 票，说明这是个无效的噪点格子，直接置空。
                if (winnerId !== 'EMPTY' && maxVotes < 3) {
                    winnerId = 'EMPTY';
                }

                row.push(winnerId);
                if (winnerId !== 'EMPTY') {
                    counts[winnerId] = (counts[winnerId] || 0) + 1;
                }
            }
            newBoardData.push(row);
        }

        const statsArray = Object.entries(counts).map(([id, count]) => {
            const colorDef = fullPalette.find(c => c.id === id); 
            return { id, count, rgb: colorDef ? colorDef.rgb : [128, 128, 128] };
        }).sort((a, b) => b.count - a.count);

        resolve({ newBoardData, statsArray });
    });
};