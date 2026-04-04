import React, { useState, useEffect, useRef } from 'react';
import { Crop, Grid3X3, Wand2, Loader2 } from 'lucide-react';

const ImageCropper = ({ src, onCrop, onCancel, showToast }) => {
  const [localSrc, setLocalSrc] = useState(src);
  const [crop, setCrop] = useState({ x: 10, y: 10, width: 80, height: 80 });
  const containerRef = useRef(null);
  const imgRef = useRef(null);
  const [dragInfo, setDragInfo] = useState(null);

  // --- 🚀 AI 抠图相关的状态 ---
  const workerRef = useRef(null);
  const [isWorkerReady, setIsWorkerReady] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);

  // 初始化 Web Worker
  useEffect(() => {
    setLocalSrc(src);
    
    // 启动挂载专属抠图 Worker
    const worker = new Worker(new URL('../../workers/rmbg.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (e) => {
        const { status, info, maskBase64, error } = e.data;
        if (status === 'progress' && info.status === 'progress') {
            setLoadingProgress(Math.round(info.progress));
        } else if (status === 'ready') {
            setIsWorkerReady(true);
        } else if (status === 'done') {
            applyMask(maskBase64);
        } else if (status === 'error') {
            showToast("⚠️ 抠图失败：" + error);
            setIsRemovingBg(false);
        }
    };

    // 告诉后台预先加载模型
    worker.postMessage({ type: 'init' });

    return () => worker.terminate(); // 退出组件时销毁 Worker
  }, [src, showToast]);

  // 将 AI 算出的蒙版与原图合并
  const applyMask = (maskBase64) => {
    const img = new Image();
    img.onload = () => {
        const mask = new Image();
        mask.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            
            // 1. 先画原图
            ctx.drawImage(img, 0, 0);
            // 2. 设置混合模式：只保留重叠的非透明部分
            ctx.globalCompositeOperation = 'destination-in';
            // 3. 画上 AI 算出来的黑白蒙版
            ctx.drawImage(mask, 0, 0, img.width, img.height);
            
            setLocalSrc(canvas.toDataURL('image/png'));
            setCrop({ x: 0, y: 0, width: 100, height: 100 });
            setIsRemovingBg(false);
            setLoadingProgress(0);
            showToast("✨ 本地 AI 主体提取完成！");
        };
        mask.src = maskBase64;
    };
    img.src = localSrc;
  };

  const executeLocalRmbg = () => {
      if (!workerRef.current) return;
      setIsRemovingBg(true);
      setLoadingProgress(0);
      workerRef.current.postMessage({ type: 'process', imageBase64: localSrc });
  };

  // --- ✂️ 原有的丝滑裁剪逻辑保持不变 ---
  const getPointerPos = (e) => {
    const rect = containerRef.current.getBoundingClientRect();
    let clientX = e.clientX, clientY = e.clientY;
    if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; clientY = e.touches[0].clientY; }
    return { x: ((clientX - rect.left) / rect.width) * 100, y: ((clientY - rect.top) / rect.height) * 100 };
  };

  const handlePointerDown = (e, mode) => {
    e.stopPropagation(); if(e.cancelable) e.preventDefault(); 
    const pos = getPointerPos(e); setDragInfo({ mode, startX: pos.x, startY: pos.y, startCrop: { ...crop } });
  };

  const handlePointerMove = (e) => {
    if (!dragInfo) return; if(e.cancelable) e.preventDefault(); 
    const pos = getPointerPos(e);
    const deltaX = pos.x - dragInfo.startX, deltaY = pos.y - dragInfo.startY;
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
        if (dragInfo.mode.includes('e')) newCrop.width = Math.max(5, Math.min(sc.width + deltaX, 100 - sc.x));
        if (dragInfo.mode.includes('s')) newCrop.height = Math.max(5, Math.min(sc.height + deltaY, 100 - sc.y));
        if (dragInfo.mode.includes('w')) {
            const actualX = Math.max(0, sc.x + Math.min(deltaX, sc.width - 5));
            newCrop.x = actualX; newCrop.width = sc.width - (actualX - sc.x);
        }
        if (dragInfo.mode.includes('n')) {
            const actualY = Math.max(0, sc.y + Math.min(deltaY, sc.height - 5));
            newCrop.y = actualY; newCrop.height = sc.height - (actualY - sc.y);
        }
    }
    setCrop(newCrop);
  };

  useEffect(() => {
      const handlePointerUp = () => setDragInfo(null);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('touchend', handlePointerUp);
      return () => { window.removeEventListener('pointerup', handlePointerUp); window.removeEventListener('touchend', handlePointerUp); };
  }, []);

  const handleConfirm = () => {
    const img = imgRef.current; if (!img) return;
    let finalCrop = { ...crop }; if (finalCrop.width < 1 || finalCrop.height < 1) finalCrop = { x: 0, y: 0, width: 100, height: 100 };
    const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d');
    const sx = (finalCrop.x / 100) * img.naturalWidth, sy = (finalCrop.y / 100) * img.naturalHeight;
    const sWidth = (finalCrop.width / 100) * img.naturalWidth, sHeight = (finalCrop.height / 100) * img.naturalHeight;
    if (sWidth <= 0 || sHeight <= 0) return;
    canvas.width = sWidth; canvas.height = sHeight;
    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);
    onCrop(canvas.toDataURL('image/png'));
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/90 flex flex-col items-center justify-center p-4 backdrop-blur-sm">
      <div className="text-white mb-4 text-center shrink-0">
        <h3 className="text-xl md:text-2xl font-bold mb-2 flex items-center justify-center">
            <Crop className="w-5 h-5 md:w-6 md:h-6 mr-2"/> 裁剪多余区域
        </h3>
        <p className="text-xs md:text-sm text-slate-300 px-4">拖拽保留所需区域，或使用 AI 剥离背景</p>
      </div>

      <div
        ref={containerRef}
        className="relative inline-block touch-none select-none shadow-2xl rounded-lg overflow-hidden bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8cmVjdCB4PSI0IiB5PSI0IiB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8L3N2Zz4=')]"
        onPointerDown={(e) => handlePointerDown(e, 'new')} 
        onPointerMove={handlePointerMove}
      >
        <img ref={imgRef} src={localSrc} className="block w-auto h-auto max-w-[95vw] max-h-[50vh] md:max-w-[80vw] md:max-h-[55vh] opacity-40 pointer-events-none" draggable={false} alt="待裁剪原图"/>
        
        <img src={localSrc} className="absolute inset-0 block w-auto h-auto max-w-[95vw] max-h-[50vh] md:max-w-[80vw] md:max-h-[55vh] pointer-events-none" draggable={false} style={{ clipPath: `polygon(${crop.x}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y + crop.height}%, ${crop.x}% ${crop.y + crop.height}%)` }} alt="高亮裁剪区"/>
        
        <div className="absolute border-[2px] md:border-[3px] border-white shadow-[0_0_0_1px_rgba(79,70,229,0.5)] flex items-center justify-center cursor-move group" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }} onPointerDown={(e) => handlePointerDown(e, 'move')}>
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

      {/* 🚀 新的纯本地 AI 抠图按钮 */}
      <div className="mt-6 w-full max-w-sm px-4 relative z-10 shrink-0">
          <button 
              onClick={executeLocalRmbg} 
              disabled={isRemovingBg} 
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-bold text-sm shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all flex justify-center items-center disabled:opacity-50 relative overflow-hidden"
          >
              {/* 进度条背景动画 */}
              {isRemovingBg && loadingProgress > 0 && loadingProgress < 100 && (
                  <div className="absolute left-0 top-0 bottom-0 bg-white/20 transition-all duration-300" style={{ width: `${loadingProgress}%` }}></div>
              )}
              
              {isRemovingBg ? <Loader2 className="w-5 h-5 mr-2 animate-spin relative z-10" /> : <Wand2 className="w-5 h-5 mr-2 relative z-10" />}
              <span className="relative z-10">
                  {isRemovingBg 
                      ? (loadingProgress > 0 && loadingProgress < 100 ? `首次需下载模型 (进度: ${loadingProgress}%)` : 'AI 运算中，这取决于您的设备性能...') 
                      : '✨ 本地 AI 智能提取主体 (免费·离线)'}
              </span>
          </button>
      </div>

      <div className="mt-4 flex gap-3 md:gap-4 w-full max-w-sm px-4 shrink-0">
        <button onClick={onCancel} className="flex-1 py-3.5 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold transition-colors text-sm md:text-base">取消</button>
        <button onClick={handleConfirm} className="flex-[2] py-3.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold shadow-lg transition-all text-sm md:text-base">确认使用图片</button>
      </div>
    </div>
  );
};

export default ImageCropper;