export const hexToRgb = (hex) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [
      parseInt(result[1], 16),
      parseInt(result[2], 16),
      parseInt(result[3], 16)
  ] : [0, 0, 0];
};

export const rgbToLab = (rgb) => {
  let r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  r = (r > 0.04045) ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = (g > 0.04045) ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = (b > 0.04045) ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  x = (x > 0.008856) ? Math.pow(x, 1/3) : (7.787 * x) + 16/116;
  y = (y > 0.008856) ? Math.pow(y, 1/3) : (7.787 * y) + 16/116;
  z = (z > 0.008856) ? Math.pow(z, 1/3) : (7.787 * z) + 16/116;
  return [(116 * y) - 16, 500 * (x - y), 200 * (y - z)];
};

// 旧版欧氏距离（保留用于快速初筛或K-Means内循环加速）
export const colorDistanceLab = (lab1, lab2) => {
  return Math.sqrt(Math.pow(lab1[0] - lab2[0], 2) + Math.pow(lab1[1] - lab2[1], 2) + Math.pow(lab1[2] - lab2[2], 2));
};

// === 核心升级 1：CIEDE2000 终极色差公式 (业界公认最准人眼感知) ===
export const colorDistanceCIEDE2000 = (lab1, lab2) => {
  const rad2deg = (rad) => 360 * rad / (2 * Math.PI);
  const deg2rad = (deg) => (2 * Math.PI) * deg / 360;
  const L1 = lab1[0], a1 = lab1[1], b1 = lab1[2];
  const L2 = lab2[0], a2 = lab2[1], b2 = lab2[2];
  const C1 = Math.sqrt(a1*a1 + b1*b1), C2 = Math.sqrt(a2*a2 + b2*b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cbar, 7) / (Math.pow(Cbar, 7) + Math.pow(25, 7))));
  const a1Prime = a1 * (1 + G), a2Prime = a2 * (1 + G);
  const C1Prime = Math.sqrt(a1Prime*a1Prime + b1*b1), C2Prime = Math.sqrt(a2Prime*a2Prime + b2*b2);
  let h1Prime = Math.atan2(b1, a1Prime); if (h1Prime < 0) h1Prime += 2 * Math.PI; h1Prime = rad2deg(h1Prime);
  let h2Prime = Math.atan2(b2, a2Prime); if (h2Prime < 0) h2Prime += 2 * Math.PI; h2Prime = rad2deg(h2Prime);
  const deltaLPrime = L2 - L1;
  const deltaCPrime = C2Prime - C1Prime;
  let deltahPrime = 0;
  if (C1Prime * C2Prime !== 0) {
      deltahPrime = h2Prime - h1Prime;
      if (deltahPrime < -180) deltahPrime += 360;
      else if (deltahPrime > 180) deltahPrime -= 360;
  }
  const deltaHPrime = 2 * Math.sqrt(C1Prime * C2Prime) * Math.sin(deg2rad(deltahPrime) / 2);
  const LbarPrime = (L1 + L2) / 2;
  const CbarPrime = (C1Prime + C2Prime) / 2;
  let hbarPrime = h1Prime + h2Prime;
  if (C1Prime * C2Prime !== 0) {
      if (Math.abs(h1Prime - h2Prime) <= 180) hbarPrime = (h1Prime + h2Prime) / 2;
      else hbarPrime = (h1Prime + h2Prime + 360) / 2;
  }
  const T = 1 - 0.17 * Math.cos(deg2rad(hbarPrime - 30)) + 0.24 * Math.cos(deg2rad(2 * hbarPrime)) + 0.32 * Math.cos(deg2rad(3 * hbarPrime + 6)) - 0.20 * Math.cos(deg2rad(4 * hbarPrime - 63));
  const deltaTheta = 30 * Math.exp(-Math.pow((hbarPrime - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(CbarPrime, 7) / (Math.pow(CbarPrime, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(LbarPrime - 50, 2)) / Math.sqrt(20 + Math.pow(LbarPrime - 50, 2));
  const Sc = 1 + 0.045 * CbarPrime;
  const Sh = 1 + 0.015 * CbarPrime * T;
  const Rt = -Math.sin(deg2rad(2 * deltaTheta)) * Rc;
  return Math.sqrt(
      Math.pow(deltaLPrime / Sl, 2) + 
      Math.pow(deltaCPrime / Sc, 2) + 
      Math.pow(deltaHPrime / Sh, 2) + 
      Rt * (deltaCPrime / Sc) * (deltaHPrime / Sh)
  );
};

// === 核心升级 2：K-Means 颜色聚类 (提取画面主色调) ===
// 输入：所有格子的 Lab 颜色数组，聚类数量 k；输出：k 个聚类中心的 Lab 坐标
export const extractPaletteKMeans = (labColors, k, maxIter = 10) => {
  if (labColors.length <= k) return labColors;
  // 1. 随机初始化 K 个聚类中心 (避免重复)
  let centroids = [];
  let usedIndices = new Set();
  while(centroids.length < k) {
      let idx = Math.floor(Math.random() * labColors.length);
      if (!usedIndices.has(idx)) {
          centroids.push([...labColors[idx]]);
          usedIndices.add(idx);
      }
  }
  let assignments = new Array(labColors.length).fill(0);
  // 2. 迭代优化
  for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      let clusterSums = Array(k).fill(0).map(() => [0, 0, 0, 0]); // L, a, b, count
      
      // 分配到最近的中心点 (K-Means内循环必须用快速的欧氏距离，否则会卡死)
      for (let i = 0; i < labColors.length; i++) {
          let color = labColors[i];
          let minDist = Infinity;
          let bestCluster = 0;
          for (let c = 0; c < k; c++) {
              let dist = colorDistanceLab(color, centroids[c]);
              if (dist < minDist) { minDist = dist; bestCluster = c; }
          }
          if (assignments[i] !== bestCluster) {
              assignments[i] = bestCluster; changed = true;
          }
          clusterSums[bestCluster][0] += color[0];
          clusterSums[bestCluster][1] += color[1];
          clusterSums[bestCluster][2] += color[2];
          clusterSums[bestCluster][3]++;
      }
      
      if (!changed) break; // 已收敛

      // 更新聚类中心
      for (let c = 0; c < k; c++) {
          let count = clusterSums[c][3];
          if (count > 0) {
              centroids[c] = [ clusterSums[c][0]/count, clusterSums[c][1]/count, clusterSums[c][2]/count ];
          }
      }
  }
  return centroids;
};

// 预计算色卡的 Lab 值
import { MARD_PALETTE } from '../constants/colors';
export const PALETTE_WITH_LAB = MARD_PALETTE.map(c => ({
  ...c, lab: rgbToLab(c.rgb)
}));