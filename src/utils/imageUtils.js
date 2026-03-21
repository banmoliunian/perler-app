// src/utils/imageUtils.js
import { MAX_IMAGE_SIZE } from '../constants/config';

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