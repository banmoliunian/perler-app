import React, { useState } from 'react';
import { X, ScanSearch, Loader2, ImageIcon, PlusCircle, Trash2, Package } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const SmartDeductModal = ({
  initialData, // { imageSrc, mimeType, base64Raw }
  onClose,
  inventory,
  syncInventoryData,
  logInventoryAction,
  showToast,
  aiProvider,
  setAiProvider,
  apiKeys,
  setApiKeys,
  saveApiConfigToDb
}) => {
  const [isEditingKey, setIsEditingKey] = useState(false);
  const [modalState, setModalState] = useState({
    isLoading: false,
    hasAnalyzed: false,
    subject: '',
    items: []
  });

  if (!initialData) return null;

  const runAiAnalysis = async () => {
    const { mimeType, base64Raw } = initialData;
    if (!mimeType || !base64Raw) return;
    
    const currentKey = apiKeys[aiProvider] || '';
    if (aiProvider !== 'gemini' && !currentKey.trim()) return showToast("⚠️ 请先输入该模型对应的 API Key");
    
    if (aiProvider !== 'gemini') {
        await saveApiConfigToDb(aiProvider, currentKey.trim());
    }
    
    setModalState(prev => ({ ...prev, isLoading: true }));
    
    const prompt = `你是一个图像分析专家。用户上传了一张带有图例的【拼豆图纸】。请完成以下任务：\n任务：提取图例中的色号与对应的数量\n- 找到图片中用料清单（图例）部分的色号，通常由单个大写字母+数字组成，例如 A1, B12, H7, M15 等。\n- 提取它们对应的需求数量。\n\n请严格按以下格式返回合法的 JSON 对象：\n{"items": [{"id": "A1", "count": 150}, {"id": "H7", "count": 20}]}\n\n严格要求：\n1. 只能返回纯 JSON 文本，绝不能包含任何 markdown 标记 (如 \`\`\`json) 或额外解释。\n2. 色号 ID 必须全部转换为大写。\n3. 如果找不到色号，items 返回 []。`;

    let resultJsonStr = "[]";
    try {
        if (aiProvider === 'gemini') {
            const apiKey = ""; // 预留内嵌的 Gemini Key 槽位
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
            const payload = { contents: [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType, data: base64Raw } }] }], generationConfig: { responseMimeType: "application/json" } };
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`); 
            const data = await res.json(); 
            resultJsonStr = data.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
        } else if (aiProvider === 'zhipu') {
            const url = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
            const payload = { model: 'glm-4v', messages: [{ role: 'user', content: [ { type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } } ] }] };
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentKey.trim()}` }, body: JSON.stringify(payload) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`); 
            const data = await res.json(); 
            resultJsonStr = data.choices?.[0]?.message?.content || "[]";
        } else if (aiProvider === 'qwen') {
            const url = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
            const payload = { model: 'qwen-vl-max', messages: [{ role: 'user', content: [ { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } }, { type: 'text', text: prompt } ] }] };
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentKey.trim()}` }, body: JSON.stringify(payload) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`); 
            const data = await res.json(); 
            resultJsonStr = data.choices?.[0]?.message?.content || "[]";
        }

        let cleaned = resultJsonStr.replace(/<\|.*?\|>/g, '');
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) cleaned = cleaned.substring(firstBrace, lastBrace + 1);
        else cleaned = "{}";
        
        cleaned = cleaned.trim(); 
        const result = JSON.parse(cleaned);
        let parsedItems = Array.isArray(result) ? result : (Array.isArray(result?.items) ? result.items : []);
        const validItems = [];
        
        parsedItems.forEach(item => {
            const upperId = String(item.id).trim().toUpperCase();
            if (MARD_PALETTE.some(c => c.id === upperId) && !isNaN(item.count)) {
                validItems.push({ id: upperId, count: Number(item.count) });
            }
        });
        
        setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: true, items: validItems }));
        if (validItems.length === 0) showToast("⚠️ 未能识别出色号，请检查图片是否包含清晰的图例。");
        else showToast("✨ AI 数量提取完成！");
    } catch (err) { 
        console.error("AI API Error:", err); 
        showToast("⚠️ 提取失败，请检查网络或确认 API Key 是否正确。");
        setModalState(prev => ({ ...prev, isLoading: false, hasAnalyzed: true, items: [] })); 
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
      if (itemsToDeduct.length === 0) return showToast("⚠️ 没有检测到有效且数量大于 0 的色号！");

      const newInventory = { ...inventory }; 
      const changes = {};
      let total = 0;
      
      itemsToDeduct.forEach(item => { 
          const currentStock = newInventory[item.id] || 0; 
          newInventory[item.id] = Math.max(0, currentStock - item.count); 
          changes[item.id] = -item.count; 
          total += item.count; 
      });
      
      syncInventoryData(newInventory); 
      const subjectName = subject.trim() || '未命名作品';
      logInventoryAction('智能扣件', `用于制作【${subjectName}】，共消耗 ${total} 颗豆子 (涉及 ${Object.keys(changes).length} 种颜色)`, changes);
      showToast(`🎉 成功扣减了 ${itemsToDeduct.length} 种颜色的库存！`);
      onClose();
  };

  return (
    <div className="fixed inset-0 z-[1000] bg-slate-900/90 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
         <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-slate-50/50 shrink-0">
                <h3 className="text-lg md:text-xl font-bold text-slate-900 flex items-center">
                  <ScanSearch className="w-5 h-5 mr-2 text-indigo-600" /> 智能图纸分析与扣减
                </h3>
                <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1">
                  <X className="w-6 h-6" />
                </button>
            </div>
            
            <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden min-h-0 bg-slate-50/50">
                {/* Left Panel */}
                <div className="w-full md:w-1/2 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0 md:shrink md:overflow-y-auto min-h-0">
                    <div className="p-4 md:p-6 bg-white border-b border-slate-200 flex flex-col gap-3 shrink-0">
                        <label className="text-sm font-bold text-slate-800">1. 选择图像识别引擎</label>
                        <select value={aiProvider} onChange={e => setAiProvider(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none font-medium">
                            <option value="gemini">Gemini 2.5 Flash (环境内置)</option>
                            <option value="zhipu">智谱清言 GLM-4V (国内推荐)</option>
                            <option value="qwen">通义千问 Qwen-VL-Max (国内推荐)</option>
                        </select>
                   
                        {aiProvider !== 'gemini' && ( (!apiKeys[aiProvider] || isEditingKey) ? (
                            <div className="flex gap-2 mt-1">
                                <input type="password" placeholder="请粘贴您的对应模型 API Key" value={apiKeys[aiProvider] || ''} onChange={e => setApiKeys(prev => ({...prev, [aiProvider]: e.target.value}))} className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-400 focus:outline-none" />
                                {isEditingKey && <button onClick={() => setIsEditingKey(false)} className="px-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-sm font-bold transition-colors">完成</button>}
                            </div>
                        ) : (
                            <div className="flex justify-between items-center bg-indigo-50 px-3 py-2 rounded-lg border border-indigo-200 mt-1">
                                <span className="text-xs text-indigo-700 font-medium">✅ 已配置专属 API Key</span>
                                <button onClick={() => setIsEditingKey(true)} className="text-xs text-indigo-600 hover:underline font-bold">修改 Key</button>
                            </div>
                        ))}
                        <button onClick={runAiAnalysis} disabled={modalState.isLoading} className="w-full mt-2 bg-indigo-600 text-white rounded-lg py-2.5 text-sm font-bold hover:bg-indigo-700 transition-colors flex justify-center items-center disabled:opacity-50 shadow-sm shadow-indigo-200">
                            {modalState.isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin"/> : <ScanSearch className="w-4 h-4 mr-2"/>}
                            {modalState.isLoading ? '正在扫描数量中...' : (modalState.hasAnalyzed ? '重新分析图纸' : '开始智能提取色号数量')}
                        </button>
                    </div>
                    <div className="flex-1 p-4 md:p-6 flex flex-col min-h-[250px] md:min-h-[200px]">
                        <p className="text-sm font-bold text-slate-800 mb-3 flex items-center"><ImageIcon className="w-4 h-4 mr-1.5"/>2. 原图对照区</p>
                        <div className="flex-1 bg-white rounded-xl border border-slate-200 flex items-center justify-center overflow-hidden relative shadow-sm">
                            <img src={initialData.imageSrc} alt="待识别图纸" className="max-w-full max-h-full object-contain mix-blend-multiply p-2" />
                        </div>
                    </div>
                </div>

                {/* Right Panel */}
                <div className="w-full md:w-1/2 flex flex-col bg-white relative shrink-0 md:shrink min-h-[350px] md:min-h-0">
                    <div className="p-4 md:p-6 pb-2 border-b border-slate-200 flex justify-between items-center shrink-0">
                        <p className="text-sm font-bold text-slate-800">3. 将要扣减的色号清单</p>
                        <span className="text-xs bg-indigo-50 text-indigo-600 px-2 py-1 rounded font-medium border border-indigo-200">支持手动修改</span>
                    </div>
                    <div className="flex-1 md:overflow-y-auto min-h-0 p-4 md:p-6 space-y-3 scrollbar-thin scrollbar-thumb-slate-300 relative">
                        {(!modalState.hasAnalyzed || modalState.isLoading) && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 bg-white/80 z-10 backdrop-blur-sm">
                                {modalState.isLoading ? ( 
                                    <><Loader2 className="w-10 h-10 animate-spin mb-3 text-indigo-500" /><p className="text-sm font-medium text-indigo-600">AI 正在努力提取色号和数量，请稍候...</p></>
                                ) : ( 
                                    <><ScanSearch className="w-12 h-12 mb-3 text-slate-300" /><p className="text-sm">点击左侧“开始”按钮召唤 AI</p></> 
                                )}
                            </div>
                        )}

                        {modalState.hasAnalyzed && !modalState.isLoading && (
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 mb-2">
                                <label className="text-xs font-bold text-slate-700 mb-1.5 block">拼豆主题 (选填，用于记录日志)</label>
                                <input type="text" placeholder="例如：皮卡丘" value={modalState.subject} onChange={(e) => setModalState(prev => ({...prev, subject: e.target.value}))} className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-medium text-slate-800" />
                            </div>
                        )}
                        
                        {modalState.hasAnalyzed && !modalState.isLoading && modalState.items.length === 0 && (
                            <div className="text-center py-8 text-slate-400"><p className="mb-2">图纸里似乎没有标准的 MARD 色号</p><p className="text-xs">您可以点击下方按钮手动添加哦</p></div>
                        )}
                        
                        {modalState.items.map((item, index) => {
                            const matchedColor = MARD_PALETTE.find(c => c.id === item.id);
                            return (
                                <div key={index} className="flex items-center gap-3 bg-slate-50 p-2 md:p-3 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 transition-colors group">
                                    <div className="w-8 h-8 md:w-10 md:h-10 rounded shadow-sm border border-slate-300 flex items-center justify-center shrink-0 bg-slate-200 overflow-hidden relative">
                                        {matchedColor ? <div className="absolute inset-0" style={{backgroundColor: `rgb(${matchedColor.rgb.join(',')})`}}></div> : <span className="text-slate-400 text-xs">?</span>}
                                    </div>
                                    <div className="flex flex-col gap-1 flex-1">
                                        <input type="text" placeholder="色号 (如 A1)" value={item.id} onChange={(e) => handleItemChange(index, 'id', e.target.value)} className="w-full bg-transparent font-bold text-slate-800 text-sm focus:outline-none focus:text-indigo-600 uppercase placeholder:font-normal" />
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <input type="number" placeholder="数量" value={item.count || ''} onChange={(e) => handleItemChange(index, 'count', e.target.value)} className="w-16 md:w-20 text-center bg-white border border-slate-300 rounded px-2 py-1 text-sm font-medium focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400" />
                                        <span className="text-xs text-slate-500">颗</span>
                                    </div>
                                    <button onClick={() => {
                                        const newItems = [...modalState.items]; newItems.splice(index, 1);
                                        setModalState(prev => ({...prev, items: newItems}));
                                    }} className="p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-lg transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            );
                        })}
                        
                        {modalState.hasAnalyzed && !modalState.isLoading && (
                            <button onClick={() => setModalState(prev => ({...prev, items: [...prev.items, { id: '', count: 0 }]}))} className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-500 font-medium hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all flex items-center justify-center text-sm mt-4">
                                <PlusCircle className="w-4 h-4 mr-2" />添加遗漏的色号
                            </button>
                        )}
                    </div>
                    
                    <div className="p-4 md:p-6 border-t border-slate-200 bg-slate-50 flex justify-end gap-3 shrink-0">
                        <button onClick={onClose} className="px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-sm font-medium transition-colors">取消</button>
                        <button onClick={confirmSmartDeduct} disabled={modalState.isLoading || !modalState.hasAnalyzed} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white hover:from-indigo-600 hover:to-violet-700 text-sm font-bold transition-colors shadow-md shadow-indigo-200 disabled:opacity-50 flex items-center">
                            <Package className="w-4 h-4 mr-2" />执行扣减
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );
};

export default SmartDeductModal;