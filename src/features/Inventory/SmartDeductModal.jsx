import React, { useState, useRef, useEffect } from 'react';
import { X, ScanSearch, Loader2, PlusCircle, Trash2, Package, Info, Crop, ZoomIn, Wand2, AlertTriangle } from 'lucide-react'; 
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';

const SmartDeductModal = ({
  activeColors, 
  initialData, 
  onClose, 
  inventory, 
  syncInventoryData,
  logInventoryAction, 
  showToast, 
  aiProvider, 
  setAiProvider
}) => {
  const [step, setStep] = useState('crop'); 
  const imgRef = useRef(null);
  const [crop, setCrop] = useState();
  const [completedCrop, setCompletedCrop] = useState(null);
  const [croppedBase64Src, setCroppedBase64Src] = useState('');

  const [modalState, setModalState] = useState({ 
      isLoading: false, hasAnalyzed: false, subject: '', items: [] 
  });

  useEffect(() => {
      if (initialData?.imageSrc) {
          setStep('crop'); setCrop(undefined); setCompletedCrop(null); setCroppedBase64Src('');
          setModalState({ isLoading: false, hasAnalyzed: false, subject: '', items: [] });
      }
  }, [initialData?.imageSrc]);

  if (!initialData) return null;

  const extractCroppedImage = async () => {
    const image = imgRef.current;
    if (!image) return null;
    const cropArea = completedCrop?.width && completedCrop?.height ? completedCrop : { x: 0, y: 0, width: image.width, height: image.height };
    const canvas = document.createElement('canvas');
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    let cropWidth = cropArea.width * scaleX;
    let cropHeight = cropArea.height * scaleY;
    let targetWidth = cropWidth;
    let targetHeight = cropHeight;
    if (targetWidth > 1200) { targetHeight = (targetHeight * 1200) / targetWidth; targetWidth = 1200; }
    canvas.width = targetWidth; canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, cropArea.x * scaleX, cropArea.y * scaleY, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);
    const base64DataUrl = canvas.toDataURL('image/jpeg', 0.8);
    setCroppedBase64Src(base64DataUrl);
    return base64DataUrl.split(',')[1];
  };

  const handleConfirmCropOnly = async () => {
      const base64Raw = await extractCroppedImage();
      if (base64Raw) setStep('verify');
  };

  const handleStartAI = async () => {
      const safeProvider = (aiProvider === 'qwen-max' || aiProvider === 'qwen-plus') ? 'qwen' : aiProvider;
      setModalState(prev => ({ ...prev, isLoading: true }));
      try {
        const pureBase64 = croppedBase64Src.includes(',') ? croppedBase64Src.split(',')[1] : croppedBase64Src;
        const response = await fetch('/api/analyze-image', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mimeType: 'image/jpeg', base64Raw: pureBase64, aiProvider: safeProvider })
        });
        const data = await response.json();
        
        if (!response.ok) throw new Error(data.error || "云端服务异常");

        let cleaned = (data.result || "[]").replace(/<\|.*?\|>/g, '');
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        cleaned = (firstBrace !== -1 && lastBrace >= firstBrace) ? cleaned.substring(firstBrace, lastBrace + 1) : "{}";
        const result = JSON.parse(cleaned);
        
        let parsedItems = Array.isArray(result) ? result : (Array.isArray(result?.items) ? result.items : []);
        const validItems = [];
        parsedItems.forEach(item => {
            let upperId = String(item.id).trim().toUpperCase().replace(/^([A-Z]+)0+([0-9]+)$/, '$1$2'); 
            if (activeColors.some(c => c.id === upperId)) validItems.push({ id: upperId, count: Number(item.count) || 0 });
        });
        
        if (validItems.length === 0) throw new Error("未能识别到有效色号，请检查图片是否清晰");
        setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: true, items: validItems }));
        
    } catch (err) { 
        setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: false, items: [] })); 
        showToast("⚠️ 当前网络拥挤或识别失败，请稍后重试或尝试切换上方模型");
        console.error("🤖 AI 识别内部报错:", err);
    }
  };

  const handleItemChange = (index, field, value) => {
      const newItems = [...modalState.items];
      if (field === 'id') newItems[index].id = value.toUpperCase(); 
      else if (field === 'count') newItems[index].count = parseInt(value, 10) || 0;
      setModalState(prev => ({ ...prev, items: newItems }));
  };

  const confirmSmartDeduct = () => {
      const { items, subject } = modalState;
      const itemsToDeduct = items.filter(item => item.id && activeColors.some(c => c.id === item.id) && item.count > 0);
      if (itemsToDeduct.length === 0) return showToast("⚠️ 无有效数据");
      const newInventory = { ...inventory }; 
      const changes = {};
      let total = 0;
      itemsToDeduct.forEach(item => { 
          newInventory[item.id] -= item.count; changes[item.id] = -item.count; total += item.count; 
      });
      syncInventoryData(newInventory); 
      logInventoryAction('智能扣减', `制作【${subject || '未命名'}】，共消耗 ${total} 颗`, changes);
      showToast(`🎉 成功扣减！`);
      onClose();
  };

  const hasInsufficient = modalState.items.some(item => {
      return item.id && activeColors.some(c => c.id === item.id) && item.count > 0 && (inventory[item.id] || 0) < item.count;
  });

  return (
    <div className="fixed inset-0 z-[1000] bg-slate-900/80 flex flex-col items-center justify-end md:justify-center p-0 md:p-4 backdrop-blur-sm animate-in fade-in">
         {/* 🚀 参考色卡弹窗布局：高度 85vh，自动避让底部安全区 */}
         <div className="bg-white rounded-t-3xl md:rounded-2xl w-full max-w-6xl h-[85vh] md:h-[85vh] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-10 md:zoom-in-95">
            
            {/* 🚀 核心优化：Header 区域！效仿微信/Instagram，把关键操作按钮全部放进头部 */}
            <div className="px-4 py-3 md:px-5 md:py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
                <h3 className="font-bold text-slate-800 flex items-center text-sm md:text-base">
                  {step === 'crop' ? <Crop className="w-4 h-4 mr-2 text-indigo-600" /> : <ScanSearch className="w-4 h-4 mr-2 text-violet-600" />} 
                  {step === 'crop' ? '第 1 步：框选图纸' : '第 2 步：核对清单'}
                </h3>
                <div className="flex gap-2 items-center">
                    <button onClick={onClose} className="px-3 md:px-4 py-1.5 rounded-lg text-slate-500 hover:bg-slate-200 text-xs md:text-sm font-medium transition-colors">
                        取消
                    </button>
                    {/* 只有在裁剪那一步，右上角才会出现确认按钮 */}
                    {step === 'crop' && (
                        <button onClick={handleConfirmCropOnly} className="px-3 md:px-4 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-xs md:text-sm font-bold transition-colors shadow-sm flex items-center">
                            <Crop className="w-3 h-3 md:w-4 md:h-4 mr-1 md:mr-1.5"/> 确认裁剪
                        </button>
                    )}
                </div>
            </div>
            
            {/* 内容区 */}
            <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0 bg-slate-100">
                
                {step === 'crop' ? (
                    // 🌟 纯粹的图纸显示区：现在没有任何按钮会在底部阻挡它了！
                    <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                        <div className="shrink-0 p-2 bg-indigo-50 text-indigo-700 text-[10px] md:text-xs font-bold flex items-center justify-center shadow-sm z-10">
                            <Info className="w-3 h-3 mr-1" /> 提示：请拖拽选框，确保【色号和数量】都在裁剪范围内
                        </div>
                        
                        {/* 图片容器 100% 占满剩余高度，天然缩放，绝对贴合 */}
                        <div className="flex-1 w-full h-full p-2 md:p-4 overflow-hidden flex items-center justify-center touch-none">
                            <ReactCrop 
                                crop={crop} 
                                onChange={c => setCrop(c)} 
                                onComplete={c => setCompletedCrop(c)} 
                                className="flex items-center justify-center" 
                                style={{ maxWidth: '100%', maxHeight: '100%' }}
                            >
                                <img 
                                    ref={imgRef} 
                                    src={initialData.imageSrc} 
                                    alt="原图" 
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} 
                                    className="pointer-events-none rounded shadow-sm block" 
                                />
                            </ReactCrop>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* 🌟 提取完成后的核对界面（拆分布局保持不变） */}
                        <div className="flex-1 flex flex-col bg-slate-100 border-b md:border-b-0 md:border-r border-slate-200 min-h-0">
                            <div className="flex-1 relative overflow-hidden touch-none cursor-move min-h-0 bg-slate-100 flex items-center justify-center p-4">
                                <div className="absolute top-2 right-2 z-20 flex gap-2">
                                    <button onClick={() => { setStep('crop'); setModalState(prev => ({...prev, hasAnalyzed: false, items: []})); }} className="bg-white/90 backdrop-blur shadow px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-600 hover:bg-white transition-colors">重新裁剪</button>
                                </div>
                                <TransformWrapper initialScale={1} minScale={0.5} maxScale={5} centerOnInit={true}>
                                    <TransformComponent wrapperStyle={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                        <img src={croppedBase64Src} alt="图例" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} className="pointer-events-none mx-auto block shadow-sm rounded" />
                                    </TransformComponent>
                                </TransformWrapper>
                            </div>
                            <div className="bg-slate-800/80 text-white text-[10px] py-1 text-center shrink-0">参照图例（可双指缩放/拖拽）</div>
                        </div>

                        {/* AI 操作及列表区 */}
                        <div className="flex-[1.2] md:flex-[1.5] lg:flex-1 flex flex-col bg-white overflow-hidden min-h-0 md:w-[350px]">
                            {!modalState.hasAnalyzed && !modalState.isLoading && (
                                <div className="flex-1 p-4 md:p-6 flex flex-col justify-center space-y-5">
                                    <div className="text-center mb-2"><Wand2 className="w-12 h-12 text-indigo-200 mx-auto mb-2" /></div>
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 block mb-1">选择 AI 视觉模型</label>
                                        <select value={aiProvider === 'qwen-max' || aiProvider === 'qwen-plus' ? 'qwen' : aiProvider} onChange={e => setAiProvider(e.target.value)} className="w-full border border-slate-200 rounded-lg px-3 py-3 text-sm font-bold bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500">
                                            <option value="zhipu">智谱 GLM-4V (推荐)</option>
                                            <option value="qwen">通义千问 VL-Max</option>
                                        </select>
                                    </div>
                                    <button onClick={handleStartAI} className="w-full bg-indigo-600 text-white rounded-xl py-3.5 text-sm font-bold shadow-lg flex justify-center items-center"><ScanSearch className="w-4 h-4 mr-2"/> 开始智能提取</button>
                                </div>
                            )}

                            {modalState.isLoading && (
                                <div className="flex-1 flex flex-col items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-2" /></div>
                            )}
                            
                            {modalState.hasAnalyzed && (
                                <div className="flex flex-col h-full min-h-0">
                                    <div className="flex-1 overflow-y-auto p-3 md:p-5 space-y-3 min-h-0 bg-slate-50/50">
                                        <div className="bg-white p-3 rounded-xl border border-slate-200 mb-4 shadow-sm">
                                            <input type="text" placeholder="拼豆主题 (选填)" value={modalState.subject} onChange={(e) => setModalState(prev => ({...prev, subject: e.target.value}))} className="w-full bg-transparent text-sm font-medium outline-none" />
                                        </div>
                                        {modalState.items.map((item, index) => {
                                            const matchedColor = activeColors.find(c => c.id === item.id);
                                            const currentStock = inventory[item.id] || 0;
                                            const isInsufficient = item.id && matchedColor && item.count > 0 && currentStock < item.count;

                                            return (
                                                <div key={index} className={`flex items-center gap-2 p-2 rounded-xl border ${isInsufficient ? 'bg-red-50 border-red-300' : 'bg-white border-slate-200'} shadow-sm`}>
                                                    <div className="w-8 h-8 rounded border relative overflow-hidden">{matchedColor ? <div className="absolute inset-0" style={{backgroundColor: `rgb(${matchedColor.rgb.join(',')})`}}></div> : <span className="m-auto text-[10px]">?</span>}</div>
                                                    <div className="flex-1 flex flex-col">
                                                        <input type="text" value={item.id} onChange={(e) => handleItemChange(index, 'id', e.target.value)} className={`w-full bg-transparent font-bold text-sm uppercase ${isInsufficient ? 'text-red-700' : 'text-slate-800'}`} />
                                                        {isInsufficient && <span className="text-[9px] text-red-500 font-bold mt-0.5"><AlertTriangle className="w-3 h-3 inline mr-0.5" />剩: {currentStock}</span>}
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <input type="number" value={item.count || ''} onChange={(e) => handleItemChange(index, 'count', e.target.value)} className={`w-14 text-center border rounded py-1.5 text-sm font-bold ${isInsufficient ? 'bg-red-100 border-red-300' : 'bg-slate-50'}`} />
                                                    </div>
                                                    <button onClick={() => { const n = [...modalState.items]; n.splice(index, 1); setModalState(prev => ({...prev, items: n})); }} className="p-1.5 text-slate-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                                                </div>
                                            );
                                        })}
                                        <button onClick={() => setModalState(prev => ({...prev, items: [...prev.items, { id: '', count: 0 }]}))} className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 font-bold text-xs flex justify-center hover:bg-white hover:border-indigo-300 transition-colors"><PlusCircle className="w-4 h-4 mr-2" /> 补充缺漏色号</button>
                                    </div>
                                    <div className="shrink-0 p-3 md:p-5 border-t bg-white pb-6 md:pb-5">
                                        <button onClick={confirmSmartDeduct} disabled={hasInsufficient} className={`w-full py-3.5 rounded-xl text-sm font-bold transition-all ${hasInsufficient ? 'bg-red-100 text-red-500 cursor-not-allowed' : 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 active:scale-95'}`}>
                                            {hasInsufficient ? '库存不足，请修改' : '确认扣减'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    </div>
  );
};
export default SmartDeductModal;