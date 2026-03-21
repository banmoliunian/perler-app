import React, { useState, useEffect, useRef } from 'react';
import { Crop, Grid3X3, Wand2, Loader2 } from 'lucide-react';

const ImageCropper = ({ src, onCrop, onCancel, showToast, removebgKey, onUpdateRemovebgKey }) => {
    const [localSrc, setLocalSrc] = useState(src);
    const [crop, setCrop] = useState({ x: 0, y: 0, width: 100, height: 100 });
    const containerRef = useRef(null);
    const imgRef = useRef(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [startPt, setStartPt] = useState({ x: 0, y: 0 });
  
    const [isRemovingBg, setIsRemovingBg] = useState(false);
    const [showKeyInput, setShowKeyInput] = useState(false);
    const [localRbgKey, setLocalRbgKey] = useState('');
  
    useEffect(() => { setLocalSrc(src); }, [src]);
  
    const getPointerPos = (e) => {
      const rect = containerRef.current.getBoundingClientRect();
      let clientX = e.clientX; let clientY = e.clientY;
      if (e.touches && e.touches.length > 0) { clientX = e.touches[0].clientX; clientY = e.touches[0].clientY; }
      return { x: ((clientX - rect.left) / rect.width) * 100, y: ((clientY - rect.top) / rect.height) * 100 };
    };
  
    const handlePointerDown = (e) => {
      if(e.cancelable) e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch(err){}
      const pos = getPointerPos(e); setStartPt(pos); setCrop({ x: pos.x, y: pos.y, width: 0, height: 0 }); setIsDrawing(true);
    };
    const handlePointerMove = (e) => {
      if (!isDrawing) return; if(e.cancelable) e.preventDefault(); const pos = getPointerPos(e);
      const x = Math.min(startPt.x, pos.x), y = Math.min(startPt.y, pos.y);
      const width = Math.abs(pos.x - startPt.x), height = Math.abs(pos.y - startPt.y);
      setCrop({ x: Math.max(0, Math.min(x, 100)), y: Math.max(0, Math.min(y, 100)), width: Math.min(width, 100 - x), height: Math.min(height, 100 - y) });
    };
    const handlePointerUp = (e) => {
      if (!isDrawing) return; try { e.target.releasePointerCapture(e.pointerId); } catch(err){}
      setIsDrawing(false); if (crop.width < 2 || crop.height < 2) { setCrop({ x: 0, y: 0, width: 100, height: 100 }); }
    };
  
    const executeRemoveBg = async (keyToUse) => {
      setIsRemovingBg(true);
      try {
          const base64Data = localSrc.includes(',') ? localSrc.split(',')[1] : localSrc;
          const res = await fetch('https://api.remove.bg/v1.0/removebg', {
              method: 'POST', headers: { 'X-Api-Key': keyToUse, 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ image_file_b64: base64Data, size: 'auto' })
          });
          if (!res.ok) {
              let errMsg = 'API Error'; if (res.status === 401 || res.status === 403) { onUpdateRemovebgKey(''); setShowKeyInput(true); }
              try { const errText = await res.text(); const err = JSON.parse(errText); errMsg = err.errors[0].title; } catch(e) {}
              throw new Error(errMsg);
          }
          const data = await res.json();
          setLocalSrc(`data:image/png;base64,${data.data.result_b64}`); setCrop({ x: 0, y: 0, width: 100, height: 100 }); setShowKeyInput(false);
          showToast("✨ AI 成功提取出画面主体！");
      } catch (e) { showToast("⚠️ 提取失败，请确认 API Key 是否有效或配额已用完。"); } finally { setIsRemovingBg(false); }
    };
  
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
        <div className="text-white mb-4 md:mb-6 text-center">
          <h3 className="text-xl md:text-2xl font-bold mb-2 flex items-center justify-center"><Crop className="w-5 h-5 md:w-6 md:h-6 mr-2"/> 裁剪与预处理</h3>
          <p className="text-xs md:text-sm text-slate-300 px-4">拖拽保留所需区域，或使用 AI 一键提取主体</p>
        </div>
  
        <div
          ref={containerRef}
          className="relative inline-block touch-none select-none max-w-[95vw] max-h-[45vh] md:max-w-[90vw] md:max-h-[50vh] shadow-2xl cursor-crosshair rounded-lg overflow-hidden bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8cmVjdCB4PSI0IiB5PSI0IiB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZWVlIiAvPgo8L3N2Zz4=')]"
          onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerUp} onTouchStart={handlePointerDown} onTouchMove={handlePointerMove} onTouchEnd={handlePointerUp} onTouchCancel={handlePointerUp}
        >
          <img ref={imgRef} src={localSrc} className="block w-auto h-auto max-w-[95vw] max-h-[45vh] md:max-w-[90vw] md:max-h-[50vh] opacity-40 pointer-events-none" draggable={false} />
          <img src={localSrc} className="absolute inset-0 block w-auto h-auto max-w-[95vw] max-h-[45vh] md:max-w-[90vw] md:max-h-[50vh] pointer-events-none" draggable={false} style={{ clipPath: `polygon(${crop.x}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y}%, ${crop.x + crop.width}% ${crop.y + crop.height}%, ${crop.x}% ${crop.y + crop.height}%)` }} />
          <div className="absolute border-[2px] md:border-[3px] border-white pointer-events-none shadow-[0_0_0_1px_rgba(79,70,229,0.5)] flex items-center justify-center" style={{ left: `${crop.x}%`, top: `${crop.y}%`, width: `${crop.width}%`, height: `${crop.height}%` }}>
             <div className="absolute top-0 left-0 w-2.5 h-2.5 md:w-3 md:h-3 bg-indigo-600 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white" />
             <div className="absolute top-0 right-0 w-2.5 h-2.5 md:w-3 md:h-3 bg-indigo-600 translate-x-1/2 -translate-y-1/2 rounded-full border border-white" />
             <div className="absolute bottom-0 left-0 w-2.5 h-2.5 md:w-3 md:h-3 bg-indigo-600 -translate-x-1/2 translate-y-1/2 rounded-full border border-white" />
             <div className="absolute bottom-0 right-0 w-2.5 h-2.5 md:w-3 md:h-3 bg-indigo-600 translate-x-1/2 translate-y-1/2 rounded-full border border-white" />
             {crop.width > 10 && crop.height > 10 && <Grid3X3 className="text-white/40 w-full h-full p-1 md:p-2 pointer-events-none" />}
          </div>
        </div>
  
        <div className="mt-5 md:mt-6 w-full max-w-sm px-4 relative z-10">
            {(!showKeyInput && removebgKey) ? (
                <div className="space-y-2">
                    <button onClick={() => executeRemoveBg(removebgKey)} disabled={isRemovingBg} className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-bold text-sm shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all flex justify-center items-center disabled:opacity-50">
                        {isRemovingBg ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Wand2 className="w-5 h-5 mr-2" />}
                        {isRemovingBg ? '正在剔除杂乱背景...' : '✨ AI 智能提取图像主体'}
                    </button>
                    {!isRemovingBg && <div className="text-center"><button onClick={() => setShowKeyInput(true)} className="text-[10px] text-slate-400 hover:text-slate-200 underline transition-colors">已连接专属 Remove.bg 接口，点击修改 Key</button></div>}
                </div>
            ) : (
                <div className="bg-slate-800/90 p-4 rounded-xl border border-slate-700 animate-in fade-in zoom-in-95 backdrop-blur-sm">
                    <p className="text-xs text-slate-300 font-medium mb-3">为保证最佳抠图质量，该功能接入了专业的 <a href="https://www.remove.bg/zh" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline font-bold">Remove.bg</a> 接口。请输入您的 API Key (将自动保存至云端)：</p>
                    <div className="flex gap-2">
                        <input type="password" value={localRbgKey} onChange={e => setLocalRbgKey(e.target.value)} placeholder="例如: kA7d8b..." className="flex-1 bg-slate-900 border border-slate-600 text-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-indigo-400" />
                        <button onClick={() => { if(!localRbgKey.trim()) return; onUpdateRemovebgKey(localRbgKey.trim()); executeRemoveBg(localRbgKey.trim()); }} className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-xs font-bold hover:bg-indigo-600 transition-colors">保存并提取</button>
                    </div>
                </div>
            )}
        </div>
  
        <div className="mt-4 md:mt-5 flex gap-3 md:gap-4 w-full max-w-sm px-4">
          <button onClick={onCancel} className="flex-1 py-3 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-medium transition-colors text-sm md:text-base">取消</button>
          <button onClick={handleConfirm} className="flex-[2] py-3 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold shadow-lg transition-all text-sm md:text-base">确认使用图片</button>
        </div>
      </div>
    );
  };

export default ImageCropper;