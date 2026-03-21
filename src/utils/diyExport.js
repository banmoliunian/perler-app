// src/utils/diyExport.js

export const exportDiyPosterNative = async (data) => {
    return new Promise((resolve) => {
        const { grid, boardSize, colorStats, totalBeads, title, author, date } = data;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        // === 1. 动态计算尺寸布局 ===
        const CELL_SIZE = Math.max(16, Math.min(32, 2400 / Math.max(boardSize.w, boardSize.h))); 
        const gridW = boardSize.w * CELL_SIZE;
        const gridH = boardSize.h * CELL_SIZE;

        // 标尺宽度 (包裹在网格外围的一圈带有数字的背景条)
        const RULER_SIZE = Math.max(18, CELL_SIZE * 0.8);

        const paddingX = 120;
        const headerH = 260; 
        const spacing = 100; 

        // 连同标尺在内的总宽度
        const totalGridW = gridW + RULER_SIZE * 2;
        const canvasW = Math.max(totalGridW + paddingX * 2, 1200); 
        const legendItemW = 160;
        const legendItemH = 80;
        const legendCols = Math.max(1, Math.floor((canvasW - paddingX * 2) / legendItemW));
        const legendRows = Math.ceil(colorStats.length / legendCols);
        const legendH = legendRows > 0 ? legendRows * legendItemH + 140 : 0;

        const canvasH = headerH + gridH + RULER_SIZE * 2 + spacing + legendH + 60;

        canvas.width = canvasW;
        canvas.height = canvasH;

        // === 2. 绘制基础背景 ===
        ctx.fillStyle = '#f8fafc'; 
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // === 3. 绘制左上角水印 ===
        ctx.font = 'bold 24px sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('✨ 半墨の拼豆工作台：DIY画板', 40, 40);

        // === 4. 绘制标题与作者信息 ===
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1e293b';
        ctx.font = 'black 56px sans-serif';
        ctx.fillText(title, canvasW / 2, 120);

        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(`创作者: ${author}  |  日期: ${date}  |  总用豆: ${totalBeads} 颗`, canvasW / 2, 180);

        // === 5. 绘制核心像素网格 ===
        // gridStartX/Y 是指“纯图纸”的左上角（标尺在它外围）
        const gridStartX = (canvasW - gridW) / 2;
        const gridStartY = headerH + RULER_SIZE;

        // 5.1 绘制最底层的白色阴影卡片 (要把四周的标尺包进去)
        ctx.shadowColor = 'rgba(0,0,0,0.08)';
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 20;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gridStartX - RULER_SIZE - 20, gridStartY - RULER_SIZE - 20, gridW + RULER_SIZE * 2 + 40, gridH + RULER_SIZE * 2 + 40);
        ctx.shadowColor = 'transparent';

        // 5.2 绘制透明马赛克底板
        const checkSize = CELL_SIZE / 2;
        for (let i = 0; i < gridW; i += checkSize) {
            for (let j = 0; j < gridH; j += checkSize) {
                ctx.fillStyle = ((Math.floor(i / checkSize) + Math.floor(j / checkSize)) % 2 === 0)
                    ? '#f1f5f9'
                    : '#e2e8f0';
                ctx.fillRect(gridStartX + i, gridStartY + j, Math.min(checkSize, gridW - i), Math.min(checkSize, gridH - j));
            }
        }

        // 5.3 遍历渲染具体的拼豆像素点
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fontSize = Math.max(9, CELL_SIZE * 0.35); 
        ctx.font = `bold ${fontSize}px Arial`;

        for (let y = 0; y < boardSize.h; y++) {
            for (let x = 0; x < boardSize.w; x++) {
                const cell = grid[y]?.[x];
                if (!cell) continue;

                const px = gridStartX + x * CELL_SIZE;
                const py = gridStartY + y * CELL_SIZE;

                ctx.fillStyle = `rgb(${cell.rgb.join(',')})`;
                ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);

                if (CELL_SIZE >= 16) {
                    const luma = 0.299 * cell.rgb[0] + 0.587 * cell.rgb[1] + 0.114 * cell.rgb[2];
                    ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                    ctx.fillText(cell.id, px + CELL_SIZE / 2, py + CELL_SIZE / 2);
                }
            }
        }

        // 5.4 绘制内部网格分割线
        for (let x = 0; x <= boardSize.w; x++) {
            const px = gridStartX + x * CELL_SIZE;
            ctx.beginPath();
            ctx.moveTo(px, gridStartY);
            ctx.lineTo(px, gridStartY + gridH);
            
            // 动态设置线宽：10格最粗(2.5)，5格居中(1.5)，1格基础(1)
            ctx.lineWidth = (x % 10 === 0) ? 2.5 : (x % 5 === 0 ? 1.5 : 1);
            // 动态设置颜色：10格最深(0.8)，5格居中(0.5)，1格基础(0.25)
            ctx.strokeStyle = (x % 10 === 0) ? 'rgba(79, 70, 229, 0.8)' : ((x % 5 === 0) ? 'rgba(79, 70, 229, 0.5)' : 'rgba(0,0,0,0.25)');
            
            ctx.stroke();
        }
        for (let y = 0; y <= boardSize.h; y++) {
            const py = gridStartY + y * CELL_SIZE;
            ctx.beginPath();
            ctx.moveTo(gridStartX, py);
            ctx.lineTo(gridStartX + gridW, py);
            
            ctx.lineWidth = (y % 10 === 0) ? 2.5 : (y % 5 === 0 ? 1.5 : 1);
            ctx.strokeStyle = (y % 10 === 0) ? 'rgba(79, 70, 229, 0.8)' : ((y % 5 === 0) ? 'rgba(79, 70, 229, 0.5)' : 'rgba(0,0,0,0.25)');
            
            ctx.stroke();
        }

        // ================= 5.5 绘制参考图样式：四面刻度标尺 =================
        // 标尺底色
        ctx.fillStyle = '#f1f5f9'; 
        ctx.fillRect(gridStartX, gridStartY - RULER_SIZE, gridW, RULER_SIZE); // 上
        ctx.fillRect(gridStartX, gridStartY + gridH, gridW, RULER_SIZE); // 下
        ctx.fillRect(gridStartX - RULER_SIZE, gridStartY, RULER_SIZE, gridH); // 左
        ctx.fillRect(gridStartX + gridW, gridStartY, RULER_SIZE, gridH); // 右

        // 标尺四个角落
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(gridStartX - RULER_SIZE, gridStartY - RULER_SIZE, RULER_SIZE, RULER_SIZE);
        ctx.fillRect(gridStartX + gridW, gridStartY - RULER_SIZE, RULER_SIZE, RULER_SIZE);
        ctx.fillRect(gridStartX - RULER_SIZE, gridStartY + gridH, RULER_SIZE, RULER_SIZE);
        ctx.fillRect(gridStartX + gridW, gridStartY + gridH, RULER_SIZE, RULER_SIZE);

        // 标尺数字与刻度线样式
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const numFontSize = Math.max(9, Math.min(16, CELL_SIZE * 0.45));
        ctx.font = `bold ${numFontSize}px Arial`;

        // 循环画 X 轴 (顶部和底部)
        for (let x = 0; x < boardSize.w; x++) {
            const px = gridStartX + x * CELL_SIZE;
            const centerX = px + CELL_SIZE / 2;
            const text = (x + 1).toString();
            
            ctx.fillText(text, centerX, gridStartY - RULER_SIZE / 2);
            ctx.fillText(text, centerX, gridStartY + gridH + RULER_SIZE / 2);

            ctx.beginPath();
            ctx.moveTo(px, gridStartY - RULER_SIZE);
            ctx.lineTo(px, gridStartY);
            ctx.moveTo(px, gridStartY + gridH);
            ctx.lineTo(px, gridStartY + gridH + RULER_SIZE);
            ctx.strokeStyle = 'rgba(0,0,0,0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(gridStartX + gridW, gridStartY - RULER_SIZE);
        ctx.lineTo(gridStartX + gridW, gridStartY);
        ctx.moveTo(gridStartX + gridW, gridStartY + gridH);
        ctx.lineTo(gridStartX + gridW, gridStartY + gridH + RULER_SIZE);
        ctx.stroke();

        // 循环画 Y 轴 (左侧和右侧)
        for (let y = 0; y < boardSize.h; y++) {
            const py = gridStartY + y * CELL_SIZE;
            const centerY = py + CELL_SIZE / 2;
            const text = (y + 1).toString();
            
            ctx.fillText(text, gridStartX - RULER_SIZE / 2, centerY);
            ctx.fillText(text, gridStartX + gridW + RULER_SIZE / 2, centerY);

            ctx.beginPath();
            ctx.moveTo(gridStartX - RULER_SIZE, py);
            ctx.lineTo(gridStartX, py);
            ctx.moveTo(gridStartX + gridW, py);
            ctx.lineTo(gridStartX + gridW + RULER_SIZE, py);
            ctx.strokeStyle = 'rgba(0,0,0,0.1)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(gridStartX - RULER_SIZE, gridStartY + gridH);
        ctx.lineTo(gridStartX, gridStartY + gridH);
        ctx.moveTo(gridStartX + gridW, gridStartY + gridH);
        ctx.lineTo(gridStartX + gridW + RULER_SIZE, gridStartY + gridH);
        ctx.stroke();

        // 为整个网格+外圈标尺画一个大边框
        ctx.beginPath();
        ctx.rect(gridStartX - RULER_SIZE, gridStartY - RULER_SIZE, gridW + RULER_SIZE * 2, gridH + RULER_SIZE * 2);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // === 6. 绘制底部用料清单 ===
        if (colorStats.length > 0) {
            const legendStartY = gridStartY + gridH + RULER_SIZE + spacing;
            const legendStartX = paddingX;

            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = 'rgba(0,0,0,0.05)';
            ctx.shadowBlur = 30;
            ctx.shadowOffsetY = 15;
            
            const roundedRect = (x, y, w, h, r) => {
                ctx.beginPath(); ctx.moveTo(x + r, y);
                ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
                ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
            };
            
            roundedRect(legendStartX - 40, legendStartY - 40, canvasW - (paddingX - 40) * 2, legendH, 24);
            ctx.fill();
            ctx.shadowColor = 'transparent';

            ctx.fillStyle = '#334155';
            ctx.font = 'bold 32px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('🎨 拼豆用料清单 (Legend)', legendStartX, legendStartY);

            const listStartY = legendStartY + 70;
            ctx.textAlign = 'center';

            colorStats.forEach((color, i) => {
                const col = i % legendCols;
                const row = Math.floor(i / legendCols);
                const px = legendStartX + col * legendItemW;
                const py = listStartY + row * legendItemH;

                ctx.fillStyle = `rgb(${color.rgb.join(',')})`;
                roundedRect(px, py, 46, 46, 10);
                ctx.fill();

                const luma = 0.299 * color.rgb[0] + 0.587 * color.rgb[1] + 0.114 * color.rgb[2];
                ctx.fillStyle = luma < 128 ? '#ffffff' : '#000000';
                ctx.font = 'bold 16px Arial';
                ctx.fillText(color.id, px + 23, py + 24);

                ctx.fillStyle = '#475569';
                ctx.font = 'bold 22px Arial';
                ctx.textAlign = 'left';
                ctx.fillText(`x ${color.count}`, px + 65, py + 32);
                ctx.textAlign = 'center';
            });
        }

        resolve(canvas.toDataURL('image/png', 1.0));
    });
};