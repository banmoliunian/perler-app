// src/utils/canvasUtils.js

// 绘制透明背景的黑白棋盘格
export const drawCheckerboard = (ctx, x, y, width, height) => {
    const size = 8;
    for (let i = 0; i < width; i += size) {
      for (let j = 0; j < height; j += size) {
        ctx.fillStyle = ((Math.floor((x + i) / size) + Math.floor((y + j) / size)) % 2 === 0) 
          ? '#f8fafc' 
          : '#cbd5e1';
        ctx.fillRect(x + i, y + j, Math.min(size, width - i), Math.min(size, height - j));
      }
    }
  };