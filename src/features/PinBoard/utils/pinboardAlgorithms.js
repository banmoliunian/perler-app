import { MARD_PALETTE } from '../../../constants/colors';

// RGB 色差计算算法 (加权欧几里得距离，更符合人眼视觉)
export const colorDistance = (r1, g1, b1, r2, g2, b2) => {
    return Math.sqrt(2 * Math.pow(r1 - r2, 2) + 4 * Math.pow(g1 - g2, 2) + 3 * Math.pow(b1 - b2, 2));
};

// 动态推算全局网格参数
// 🚀 确保这里有 export 关键字，解决 Vite 找不到导出的报错
export const getGridParams = (step, gridTL, gridBR, SAMPLE_GRID_SIZE = 5) => {
    if (step !== 'grid_br' && step !== 'play' && step !== 'processing') return null;

    const startX = Math.min(gridTL.x, gridBR.x);
    const startY = Math.min(gridTL.y, gridBR.y);
    const widthPct = Math.abs(gridBR.x - gridTL.x);
    const heightPct = Math.abs(gridBR.y - gridTL.y);

    if (widthPct < 1 || heightPct < 1) return null;

    const cellWidthPct = widthPct / SAMPLE_GRID_SIZE;
    const cellHeightPct = heightPct / SAMPLE_GRID_SIZE;

    const totalCols = Math.round(100 / cellWidthPct);
    const totalRows = Math.round(100 / cellHeightPct);

    return { startX, startY, widthPct, heightPct, cellWidthPct, cellHeightPct, totalCols, totalRows };
};

// Canvas 像素扫描与色差匹配引擎
export const extractColorsFromCanvas = (image, gridParams) => {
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
        const palette = (MARD_PALETTE && MARD_PALETTE.length > 0) ? MARD_PALETTE : [];

        for (let r = 0; r < totalRows; r++) {
            const row = [];
            for (let c = 0; c < totalCols; c++) {
                // 🚀 核心修改：避障采样法
                // 将采样点从正中心移动到左上角向内 25% 的位置，完美避开图纸格子中间印着的色号文字
                const x = Math.floor(c * cellW + cellW * 0.25);
                const y = Math.floor(r * cellH + cellH * 0.25);
                
                const pixel = ctx.getImageData(x, y, 1, 1).data;
                
                let bestMatchId = 'UNKNOWN';
                let minDistance = Infinity;

                if (palette.length > 0) {
                    palette.forEach(color => {
                        if (!color.rgb) return;
                        const dist = colorDistance(pixel[0], pixel[1], pixel[2], color.rgb[0], color.rgb[1], color.rgb[2]);
                        if (dist < minDistance) {
                            minDistance = dist;
                            bestMatchId = color.id;
                        }
                    });
                }

                row.push(bestMatchId);
                counts[bestMatchId] = (counts[bestMatchId] || 0) + 1;
            }
            newBoardData.push(row);
        }

        const statsArray = Object.entries(counts).map(([id, count]) => {
            const colorDef = palette.find(c => c.id === id);
            return { id, count, rgb: colorDef ? colorDef.rgb : [128, 128, 128] };
        }).sort((a, b) => b.count - a.count);

        resolve({ newBoardData, statsArray });
    });
};