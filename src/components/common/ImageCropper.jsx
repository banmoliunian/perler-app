import React, { useState, useEffect, useRef } from 'react';
import { Crop, Grid3X3 } from 'lucide-react';

const ImageCropper = ({ src, onCrop, onCancel }) => {
  const [crop, setCrop] = useState({ x: 10, y: 10, width: 80, height: 80 });
  const containerRef = useRef(null);
  const imgRef = useRef(null);
  const [dragInfo, setDragInfo] = useState(null);

  const getPointerPos = (e) => {
    const rect = containerRef.current.getBoundingClientRect();
    let clientX = e.clientX; 
    let clientY = e.clientY;
    if (e.touches && e.touches.length > 0) { 
        clientX = e.touches[0].clientX; 
        clientY = e.touches[0].clientY; 
    }
    return { 
        x: ((clientX - rect.left) / rect.width) * 100, 
        y: ((clientY - rect.top) / rect.height) * 100 
    };
  };

  const handlePointerDown = (e, mode) => {
    e.stopPropagation();
    if(e.cancelable) e.preventDefault(); 
    const pos = getPointerPos(e); 
    setDragInfo({ mode, startX: pos.x, startY: pos.y, startCrop: { ...crop } });
  };

  const handlePointerMove = (e) => {
    if (!dragInfo) return; 
    if(e.cancelable) e.preventDefault(); 
    
    const pos = getPointerPos(e);
    const deltaX = pos.x - dragInfo.startX;
    const deltaY = pos.y - dragInfo.startY;
    const sc = dragInfo.startCrop;
    
    let newCrop = { ...crop };

    if (dragInfo.mode === 'new') {
        newCrop.x = Math.max(0, Math.min(dragInfo.startX, pos.x));
        newCrop.y = Math.max(0, Math.min(dragInfo.startY, pos.y));
        newCrop.width = Math.min(100 - newCrop.x, Math.abs(pos.x - dragInfo.startX));
        newCrop.height = Math.min(100 - newCrop.y, Math.abs(pos.y - dragInfo.startY));
    } else if (dragInfo.mode === 'move') {
        newCrop.x = Math.max(0, Math.min(sc.x + deltaX, 100 - sc.width));
        newCrop.y = Math.max(0, Math.min(sc.y + deltaY, 100 - sc.height));
    } else {
        if (dragInfo.mode.includes('e')) {
            newCrop.width = Math.max(5, Math.min(sc.width + deltaX, 100 - sc.x));
        }
        if (dragInfo.mode.includes('s')) {
            newCrop.height = Math.max(5, Math.min(sc.height + deltaY, 100 - sc.y));
        }
        if (dragInfo.mode.includes('w')) {
            const maxDelta = sc.width - 5;
            const allowedDeltaX = Math.min(deltaX, maxDelta);
            const actualX = Math.max(0, sc.x + allowedDeltaX);
            newCrop.x = actualX;
            newCrop.width = sc.width - (actualX - sc.x);
        }
        if (dragInfo.mode.includes('n')) {
            const maxDelta = sc.height - 5;
            const allowedDeltaY = Math.min(deltaY, maxDelta);
            const actualY = Math.max(0, sc.y + allowedDeltaY);
            newCrop.y = actualY;
            newCrop.height = sc.height - (actualY - sc.y);
        }
    }
    setCrop(newCrop);
  };

  useEffect(() => {
      const handlePointerUp = () => setDragInfo(null);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('touchend', handlePointerUp);
      return () => {
          window.removeEventListener('pointerup', handlePointerUp);
          window.removeEventListener('touchend', handlePointerUp);
      };
  }, []);

  const handleConfirm = () => {
    const img = imgRef.current; 
    if (!img) return;
    let finalCrop = { ...crop }; 
    if (finalCrop.width < 1 || finalCrop.height < 1) finalCrop = { x: 0, y: 0, width: 100, height: 100 };
    
    const canvas = document.createElement('canvas'); 
    const ctx = canvas.getContext('2d');
    const sx = (finalCrop.x / 100) * img.naturalWidth, sy = (finalCrop.y / 100) * img.naturalHeight;
    const sWidth = (finalCrop.width / 100) * img.naturalWidth, sHeight = (finalCrop.height / 100) * img.naturalHeight;
    
    if (sWidth <= 0 || sHeight <= 0) return;
    canvas.width = sWidth; 
    canvas.height = sHeight;
    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);
    onCrop(canvas.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/90 flex flex-col items-center justify-center p-4 backdrop-blur-sm">
      <div className="text-white mb-6 text-center shrink-0">
        <h3 className="text-xl md:text-2xl font-bold mb-2 flex items-center justify-center">
            <Crop className="w-5 h-5 md:w-6 md:h-6 mr-2"/> 裁剪多余区域
        </h3>
        <p className="text-xs md:text-sm text-slate-300 px-4">拖动边缘或角落微调，拖动中心移动位置</p>
      </div>

      <div
        ref={containerRef}
        className="relative inline-block touch-none select-none shadow-2xl rounded-lg overflow-hidden bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8cmVjdCB4PSI0IiB5PSI0IiB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8L3N2Zz4=')]"
        onPointerDown={(e) => handlePointerDown(e, 'new')} 
        onPointerMove={handlePointerMove}
      >
        <img 
            ref={imgRef} 
            src={src} 
            className="block w-auto h-auto max-w-[95vw] max-h-[55vh] md:max-w-[80vw] md:max-h-[60vh] opacity-40 pointer-events-none" 
            draggable={false} 
            alt="待裁剪原图"
        />
        
        <img 
            src={src} 
            className="absolute inset-0 block w-auto h-auto max-w-[95vw] max-h-[55vh] md:max-w-[80vw] md:max-h-[60vh] pointer-events-none" 
            draggable={false} 
            style={{ clipPath: `polygon(${crop.x}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y + crop.height}%, ${crop.x}% ${crop.y + crop.height}%)` }} 
            alt="高亮裁剪区"
        />
        
        <div 
            className="absolute border-[2px] md:border-[3px] border-white shadow-[0_0_0_1px_rgba(79,70,229,0.5)] flex items-center justify-center cursor-move group" 
            style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }}
            onPointerDown={(e) => handlePointerDown(e, 'move')}
        >
           {crop.width > 15 && crop.height > 15 && <Grid3X3 className="text-white/50 w-full h-full p-2 pointer-events-none" />}
           
           <div className="absolute top-0 left-0 w-6 h-6 md:w-8 md:h-8 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize flex items-center justify-center" onPointerDown={(e) => handlePointerDown(e, 'nw')}>
               <div className="w-3 h-3 md:w-4 md:h-4 bg-indigo-600 rounded-full border-[2px] border-white shadow-sm transition-transform group-hover:scale-110" />
           </div>
           <div className="absolute top-0 right-0 w-6 h-6 md:w-8 md:h-8 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize flex items-center justify-center" onPointerDown={(e) => handlePointerDown(e, 'ne')}>
               <div className="w-3 h-3 md:w-4 md:h-4 bg-indigo-600 rounded-full border-[2px] border-white shadow-sm transition-transform group-hover:scale-110" />
           </div>
           <div className="absolute bottom-0 left-0 w-6 h-6 md:w-8 md:h-8 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize flex items-center justify-center" onPointerDown={(e) => handlePointerDown(e, 'sw')}>
               <div className="w-3 h-3 md:w-4 md:h-4 bg-indigo-600 rounded-full border-[2px] border-white shadow-sm transition-transform group-hover:scale-110" />
           </div>
           <div className="absolute bottom-0 right-0 w-6 h-6 md:w-8 md:h-8 translate-x-1/2 translate-y-1/2 cursor-nwse-resize flex items-center justify-center" onPointerDown={(e) => handlePointerDown(e, 'se')}>
               <div className="w-3 h-3 md:w-4 md:h-4 bg-indigo-600 rounded-full border-[2px] border-white shadow-sm transition-transform group-hover:scale-110" />
           </div>
        </div>
      </div>

      <div className="mt-8 flex gap-3 md:gap-4 w-full max-w-sm px-4 shrink-0">
        <button onClick={onCancel} className="flex-1 py-3.5 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold transition-colors text-sm md:text-base">
            放弃更改
        </button>
        <button onClick={handleConfirm} className="flex-[2] py-3.5 rounded-xl bg-gradient-to-r from-indigo-500 to-indigo-600 text-white hover:from-indigo-600 hover:to-indigo-700 font-bold shadow-lg shadow-indigo-500/30 transition-all text-sm md:text-base">
            确认裁剪
        </button>
      </div>
    </div>
  );
};

export default ImageCropper;