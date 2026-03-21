// src/utils/imageUtils.js
import {
  MAX_IMAGE_SIZE
} from '../constants/config';

// 压缩上传的图片，限制最大尺寸
export const compressImage = (file) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height && width > MAX_IMAGE_SIZE) {
          height *= MAX_IMAGE_SIZE / width;
          width = MAX_IMAGE_SIZE;
        } else if (height > MAX_IMAGE_SIZE) {
          width *= MAX_IMAGE_SIZE / height;
          height = MAX_IMAGE_SIZE;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
};

// === 核心升级 1：轻量级双边滤波 (保边磨皮神器) ===
export const applyBilateralFilter = (imageData, width, height, radius = 2, sigmaSpace = 10, sigmaColor = 40) => {
  const data = imageData.data;
  const output = new Uint8ClampedArray(data);

  // 预计算空间权重模板
  const spatialWeights = new Float32Array((radius * 2 + 1) * (radius * 2 + 1));
  for (let cy = -radius; cy <= radius; cy++) {
      for (let cx = -radius; cx <= radius; cx++) {
          spatialWeights[(cy + radius) * (radius * 2 + 1) + (cx + radius)] = 
              Math.exp(-(cx * cx + cy * cy) / (2 * sigmaSpace * sigmaSpace));
      }
  }

  for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
          const cIdx = (y * width + x) * 4;
          const r = data[cIdx], g = data[cIdx + 1], b = data[cIdx + 2], a = data[cIdx + 3];
          
          if (a < 50) continue; // 透明像素跳过

          let sumR = 0, sumG = 0, sumB = 0, weightSum = 0;

          for (let cy = -radius; cy <= radius; cy++) {
              const ny = y + cy;
              if (ny < 0 || ny >= height) continue;
              for (let cx = -radius; cx <= radius; cx++) {
                  const nx = x + cx;
                  if (nx < 0 || nx >= width) continue;

                  const nIdx = (ny * width + nx) * 4;
                  const nr = data[nIdx], ng = data[nIdx + 1], nb = data[nIdx + 2];

                  const dr = r - nr, dg = g - ng, db = b - nb;
                  // 计算颜色差异权重
                  const wColor = Math.exp(-(dr*dr + dg*dg + db*db) / (2 * sigmaColor * sigmaColor));
                  const wSpace = spatialWeights[(cy + radius) * (radius * 2 + 1) + (cx + radius)];
                  
                  const w = wColor * wSpace;
                  sumR += nr * w; sumG += ng * w; sumB += nb * w;
                  weightSum += w;
              }
          }

          output[cIdx] = sumR / weightSum;
          output[cIdx + 1] = sumG / weightSum;
          output[cIdx + 2] = sumB / weightSum;
      }
  }

  for (let i = 0; i < data.length; i++) data[i] = output[i];
  return imageData;
};

// === 核心升级 2：色阶扁平化 ===
export const applyPosterization = (imageData, levels = 6) => {
  const data = imageData.data;
  const step = 255 / (levels - 1);
  for (let i = 0; i < data.length; i += 4) {
      if (data[i+3] === 0) continue; 
      data[i] = Math.round(data[i] / step) * step;
      data[i+1] = Math.round(data[i+1] / step) * step;
      data[i+2] = Math.round(data[i+2] / step) * step;
  }
  return imageData;
};