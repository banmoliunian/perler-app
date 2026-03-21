// src/utils/colorUtils.js
import { MARD_PALETTE } from '../constants/colors';

// RGB 转 LAB 颜色空间算法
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

// 计算两个 LAB 颜色的距离 (欧式距离)
export const colorDistanceLab = (lab1, lab2) => {
  return Math.sqrt(
    Math.pow(lab1[0] - lab2[0], 2) + 
    Math.pow(lab1[1] - lab2[1], 2) + 
    Math.pow(lab1[2] - lab2[2], 2)
  );
};

// 预处理带有 LAB 属性的色板，供主转换算法使用
export const PALETTE_WITH_LAB = MARD_PALETTE.map(c => ({ 
  ...c, 
  lab: rgbToLab(c.rgb) 
}));