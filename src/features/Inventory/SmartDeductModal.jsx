import React, { useState, useRef, useEffect } from 'react';
import { X, ScanSearch, Loader2, PlusCircle, Trash2, Package, Info, Crop, Wand2, AlertTriangle, ImageIcon } from 'lucide-react';
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { MARD_PALETTE } from '../../constants/colors';

const SmartDeductModal = ({
    initialData,
    onClose,
    inventory,
    syncInventoryData,
    logInventoryAction,
    showToast,
    aiProvider,
    setAiProvider,
    setDialog 
}) => {
    const [step, setStep] = useState('crop');
    const imgRef = useRef(null);
    const [crop, setCrop] = useState();
    const [completedCrop, setCompletedCrop] = useState(null);
    const [croppedBase64Src, setCroppedBase64Src] = useState('');

    const [modalState, setModalState] = useState({
        isLoading: false,
        hasAnalyzed: false,
        subject: '',
        items: []
    });

    useEffect(() => {
        if (initialData?.imageSrc) {
            setStep('crop');
            setCrop(undefined);
            setCompletedCrop(null);
            setCroppedBase64Src('');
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
        if (targetWidth > 1200) {
            targetHeight = (targetHeight * 1200) / targetWidth;
            targetWidth = 1200;
        }
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, cropArea.x * scaleX, cropArea.y * scaleY, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);
        const base64DataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setCroppedBase64Src(base64DataUrl);
        return base64DataUrl.split(',')[1];
    };

    const handleConfirmCropOnly = async () => {
        const base64Raw = await extractCroppedImage();
        if (base64Raw) {
            setStep('verify');
        }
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
                if (MARD_PALETTE.some(c => c.id === upperId)) validItems.push({ id: upperId, count: Number(item.count) || 0 });
            });

            if (validItems.length === 0) throw new Error("未能识别到有效色号");
            setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: true, items: validItems }));
            showToast("✨ 数据提取成功！");
        } catch (err) {
            setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: false, items: [] }));
            showToast("⚠️ 当前网络拥挤或识别失败，请重试或更换模型");
            console.error("🤖 AI Error:", err);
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
        const itemsToDeduct = items.filter(item => item.id && MARD_PALETTE.some(c => c.id === item.id) && item.count > 0);
        if (itemsToDeduct.length === 0) return showToast("⚠️ 无有效数据可扣减");

        const insufficientColors = [];
        itemsToDeduct.forEach(item => {
            const currentStock = inventory[item.id] || 0;
            if (currentStock < item.count) insufficientColors.push(`• 色号 ${item.id} (缺 ${item.count - currentStock} 颗)`);
        });

        if (insufficientColors.length > 0) {
            if (setDialog) {
                setDialog({
                    message: `⚠️ 库存不足，无法完成扣减！\n\n缺少以下原料：\n${insufficientColors.join('\n')}\n\n请修改所需数量，或补充库存后再执行此操作。`,
                    confirmText: "我知道了",
                    onConfirm: () => setDialog(null)
                });
            } else {
                showToast("❌ 库存不足！无法扣减。");
            }
            return;
        }

        const newInventory = { ...inventory };
        const changes = {};
        let total = 0;
        itemsToDeduct.forEach(item => {
            newInventory[item.id] -= item.count;
            changes[item.id] = -item.count;
            total += item.count;
        });
        syncInventoryData(newInventory);
        logInventoryAction('智能扣减', `制作【${subject || '未命名'}】，共消耗 ${total} 颗`, changes);
        showToast(`🎉 成功扣减了 ${itemsToDeduct.length} 个色号！`);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[1000] bg-slate-900/90 flex items-center justify-center p-2 md:p-4 backdrop-blur-sm animate-in fade-in duration-200">
             <div className="bg-white rounded-2xl w-full max-w-5xl h-[95vh] md:max-h-[90vh] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center px-4 md:px-6 py-3.5 md:py-4 border-b border-slate-200 bg-slate-50/50 shrink-0">
                    <h3 className="text-lg md:text-xl font-bold text-slate-900 flex items-center">
                        {step === 'crop' ? <Crop className="w-5 h-5 mr-2 text-indigo-600" /> : <ScanSearch className="w-5 h-5 mr-2 text-violet-600" />}
                        {step === 'crop' ? '第一步：请框选图例' : '第二步：AI提取与核对'}
                    </h3>
                    <button onClick={onClose} className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-colors p-1.5"><X className="w-6 h-6" /></button>
                </div>
                
                <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0 bg-slate-50/50">
                    
                    <div className={`w-full ${step === 'crop' ? 'h-[50vh] md:flex-[1.5]' : 'h-[42vh] md:w-[45%] lg:w-[40%]'} md:h-full border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0 min-h-0 bg-white relative z-10 shadow-sm md:shadow-none transition-all`}>
                        {step === 'crop' ? (
                            <div className="flex flex-col h-full overflow-hidden min-h-0">
                                <div className="p-2.5 bg-indigo-50 text-indigo-700 text-xs font-bold shrink-0 flex items-center justify-center border-b border-indigo-100">
                                    <Info className="w-4 h-4 mr-1.5" /> 请拖动边框，仅保留“色号和数量”区域，排除成品图案干扰
                                </div>
                                <div className="flex-1 p-2 md:p-6 overflow-y-auto overflow-x-hidden flex items-start justify-center bg-slate-100/50 shadow-inner">
                                    <ReactCrop crop={crop} onChange={c => setCrop(c)} onComplete={c => setCompletedCrop(c)} className="max-w-full md:my-auto pb-10">
                                        <img ref={imgRef} src={initialData.imageSrc} alt="原图" className="max-w-full h-auto object-contain pointer-events-none rounded shadow-sm" />
                                    </ReactCrop>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col h-full min-h-0 relative">
                                <div className="p-3 md:p-5 border-b border-slate-100 flex flex-col gap-2 shrink-0">
                                    <div className="flex items-center gap-2">
                                        <select value={aiProvider} onChange={e => setAiProvider(e.target.value)} className="flex-1 border border-slate-300 rounded-lg px-2 py-2 text-sm focus:ring-2 focus:ring-indigo-400 font-bold bg-slate-50 outline-none">
                                            <option value="zhipu">智谱清言</option>
                                            <option value="qwen">通义千问</option>
                                        </select>
                                        <button onClick={handleStartAI} disabled={modalState.isLoading} className="bg-indigo-600 text-white rounded-lg px-3 py-2 text-sm font-bold hover:bg-indigo-700 flex items-center disabled:opacity-50 shrink-0">
                                            {modalState.isLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin"/> : <ScanSearch className="w-4 h-4 mr-1.5"/>}
                                            {modalState.hasAnalyzed ? '重新读取' : '提取数据'}
                                        </button>
                                    </div>
                                </div>
                                
                                <div className="flex-1 flex flex-col min-h-0 p-3 md:p-5">
                                    <div className="flex justify-between items-center mb-2 shrink-0">
                                        <p className="text-sm font-bold text-slate-800 flex items-center"><ImageIcon className="w-4 h-4 mr-1.5 text-indigo-500"/>图例对照</p>
                                        <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-1 rounded font-medium">支持滚轮或双指缩放拖拽</span>
                                    </div>
                                    
                                    {/* 🚀 去除悬浮操作条，保持页面清爽 */}
                                    <div className="flex-1 bg-slate-100 rounded-xl border-2 border-slate-200 overflow-hidden relative cursor-grab active:cursor-grabbing">
                                        <TransformWrapper initialScale={1} minScale={0.5} maxScale={5} centerOnInit={true}>
                                            <TransformComponent wrapperStyle={{ width: "100%", height: "100%" }}>
                                                <img src={croppedBase64Src} draggable="false" className="max-w-full max-h-full object-contain pointer-events-none bg-white shadow-sm" alt="图例" />
                                            </TransformComponent>
                                        </TransformWrapper>
                                        
                                        <button onClick={() => { setStep('crop'); setModalState(prev => ({ ...prev, hasAnalyzed: false, items: [] })); }} className="absolute top-2 right-2 bg-white/90 backdrop-blur shadow-sm px-3 py-1.5 rounded-lg text-[11px] font-bold text-indigo-600 border border-indigo-100 hover:bg-indigo-50 z-20 transition-colors">
                                            重新裁剪
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className={`w-full flex-1 ${step === 'crop' ? 'md:w-[350px]' : 'md:w-[55%] lg:w-[60%]'} flex flex-col bg-white relative min-h-0`}>
                        {step === 'crop' ? (
                            <div className="p-4 shadow-[0_-4px_10px_rgba(0,0,0,0.05)] md:shadow-none bg-white mt-auto md:mt-0">
                                <button onClick={handleConfirmCropOnly} className="w-full bg-indigo-600 text-white rounded-xl py-3.5 text-sm font-bold shadow-lg shadow-indigo-100 flex justify-center items-center hover:bg-indigo-700 transition-colors">
                                    <Crop className="w-4 h-4 mr-2" /> 确认裁剪并进入下一步
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="p-3 md:p-5 pb-2 border-b border-slate-100 flex justify-between items-center shrink-0 bg-white z-10 shadow-sm">
                                    <p className="text-sm font-bold text-slate-800">核对清单</p>
                                    <span className="text-xs bg-indigo-50 text-indigo-600 px-2 py-1 rounded font-medium border border-indigo-200">可手动修正漏网之鱼</span>
                                </div>

                                <div className="flex-1 overflow-y-auto p-3 md:p-5 space-y-3 scrollbar-thin scrollbar-thumb-slate-300 relative pb-6">
                                    {(!modalState.hasAnalyzed || modalState.isLoading) && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 bg-white/90 z-10 backdrop-blur-sm">
                                            {modalState.isLoading ? ( 
                                                <><Loader2 className="w-10 h-10 animate-spin mb-3 text-indigo-500" /><p className="text-sm font-medium text-indigo-600">AI 正在努力提取数量，请稍候...</p></>
                                            ) : ( 
                                                <><Wand2 className="w-12 h-12 mb-3 text-indigo-200" /><p className="text-sm font-bold text-slate-600">点击左侧按钮开始提取</p></> 
                                            )}
                                        </div>
                                    )}

                                    {modalState.hasAnalyzed && !modalState.isLoading && (
                                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 mb-2">
                                            <label className="text-xs font-bold text-slate-700 mb-1.5 block">本次作品名称 (选填，记录日志用)</label>
                                            <input type="text" placeholder="例如：大头皮卡丘" value={modalState.subject} onChange={(e) => setModalState(prev => ({...prev, subject: e.target.value}))} className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-medium text-slate-800 shadow-inner" />
                                        </div>
                                    )}
                                    
                                    {modalState.items.map((item, index) => {
                                        const matchedColor = MARD_PALETTE.find(c => c.id === item.id);
                                        const currentStock = inventory[item.id] || 0;
                                        const isInsufficient = item.id && matchedColor && item.count > 0 && currentStock < item.count;

                                        return (
                                            <div key={index} className={`flex items-center gap-2 md:gap-3 p-2 md:p-3 rounded-xl border shadow-sm transition-colors group
                                                ${isInsufficient ? 'bg-red-50 border-red-300 shadow-[0_0_10px_rgba(239,68,68,0.1)]' : 'bg-slate-50 border-slate-200 hover:border-indigo-300'}`}>
                                                <div className="w-8 h-8 md:w-10 md:h-10 rounded border border-slate-300 flex items-center justify-center shrink-0 bg-slate-200 overflow-hidden relative shadow-inner">
                                                    {matchedColor ? <div className="absolute inset-0" style={{backgroundColor: `rgb(${matchedColor.rgb.join(',')})`}}></div> : <span className="text-slate-400 text-xs font-bold">?</span>}
                                                </div>
                                                <div className="flex flex-col flex-1 min-w-0">
                                                    <input type="text" placeholder="色号 (如 A1)" value={item.id} onChange={(e) => handleItemChange(index, 'id', e.target.value)} className={`w-full bg-transparent font-black text-sm md:text-base focus:outline-none uppercase placeholder:font-normal ${isInsufficient ? 'text-red-700' : 'text-slate-800 focus:text-indigo-600'}`} />
                                                    {isInsufficient && (
                                                        <span className="text-[9px] text-red-500 font-bold mt-0.5 flex items-center">
                                                            <AlertTriangle className="w-3 h-3 mr-0.5" /> 仅剩: {currentStock} 颗
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <input type="number" placeholder="数量" value={item.count || ''} onChange={(e) => handleItemChange(index, 'count', e.target.value)} className={`w-16 md:w-20 text-center border rounded px-2 py-1.5 text-sm font-bold focus:outline-none focus:ring-2 shadow-inner ${isInsufficient ? 'bg-red-100 border-red-300 text-red-700 focus:ring-red-400' : 'bg-white border-slate-300 text-slate-800 focus:border-indigo-400 focus:ring-indigo-400'}`} />
                                                    <span className={`text-xs ${isInsufficient ? 'text-red-500 font-bold' : 'text-slate-500'}`}>颗</span>
                                                </div>
                                                <button onClick={() => {
                                                    const newItems = [...modalState.items]; newItems.splice(index, 1);
                                                    setModalState(prev => ({...prev, items: newItems}));
                                                }} className="p-2 text-slate-400 hover:bg-rose-100 hover:text-rose-600 rounded-lg transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        );
                                    })}
                                    
                                    {modalState.hasAnalyzed && !modalState.isLoading && (
                                        <button onClick={() => setModalState(prev => ({...prev, items: [...prev.items, { id: '', count: 0 }]}))} className="w-full py-3 border-2 border-dashed border-slate-300 bg-white rounded-xl text-slate-500 font-bold hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all flex items-center justify-center text-sm mt-4 shadow-sm">
                                            <PlusCircle className="w-4 h-4 mr-2" />增加遗漏色号
                                        </button>
                                    )}
                                </div>
                                
                                <div className="p-3 md:p-5 border-t border-slate-200 bg-white flex justify-end gap-3 shrink-0 shadow-[0_-4px_10px_rgba(0,0,0,0.02)] z-20">
                                    <button onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 text-sm font-bold transition-colors">取消</button>
                                    <button onClick={confirmSmartDeduct} disabled={modalState.isLoading || !modalState.hasAnalyzed} className="flex-1 md:flex-none px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white hover:from-indigo-600 hover:to-violet-700 text-sm font-bold transition-all shadow-lg shadow-indigo-500/30 disabled:opacity-50 disabled:shadow-none flex items-center justify-center">
                                        <Package className="w-4 h-4 mr-2" />执行扣减
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SmartDeductModal;