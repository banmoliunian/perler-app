import React, { useState } from 'react';
import { X, ScanSearch, Loader2, ImageIcon, PlusCircle, Trash2, Package } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';
import { AI_CONFIG } from '../../constants/config'; // 🚀 引入配置

const SmartDeductModal = ({
  initialData, 
  onClose,
  inventory,
  syncInventoryData,
  logInventoryAction,
  showToast,
  aiProvider,
  setAiProvider
}) => {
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
    
    // 🚀 直接从配置读取，不再依赖用户输入
    const currentKey = AI_CONFIG[aiProvider];
    
    if (!currentKey) {
        return showToast(`⚠️ 未检测到 ${aiProvider} 的 API 配置，请检查环境变量。`);
    }
    
    setModalState(prev => ({ ...prev, isLoading: true }));
    
    const prompt = `你是一个图像分析专家。用户上传了一张带有图例的【拼豆图纸】。请完成以下任务：\n任务：提取图例中的色号与对应的数量\n- 找到图片中用料清单（图例）部分的色号，通常由单个大写字母+数字组成，例如 A1, B12, H7, M15 等。\n- 提取它们对应的需求数量。\n\n请严格按以下格式返回合法的 JSON 对象：\n{"items": [{"id": "A1", "count": 150}, {"id": "H7", "count": 20}]}\n\n严格要求：\n1. 只能返回纯 JSON 文本，绝不能包含任何 markdown 标记 (如 \`\`\`json) 或额外解释。\n2. 色号 ID 必须全部转换为大写。\n3. 如果找不到色号，items 返回 []。`;

    let resultJsonStr = "[]";
    try {
        if (aiProvider === 'zhipu') {
            const url = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
            const payload = { model: 'glm-4v', messages: [{ role: 'user', content: [ { type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } } ] }] };
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentKey}` }, body: JSON.stringify(payload) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`); 
            const data = await res.json(); 
            resultJsonStr = data.choices?.[0]?.message?.content || "[]";
        } else if (aiProvider === 'qwen') {
            const url = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
            const payload = { model: 'qwen-vl-max', messages: [{ role: 'user', content: [ { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Raw}` } }, { type: 'text', text: prompt } ] }] };
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentKey}` }, body: JSON.stringify(payload) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`); 
            const data = await res.json(); 
            resultJsonStr = data.choices?.[0]?.message?.content || "[]";
        }

        let cleaned = resultJsonStr.replace(/<\|.*?\|>/g, '');
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) cleaned = cleaned.substring(firstBrace, lastBrace + 1);
        else cleaned = "{}";
        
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
        showToast(validItems.length > 0 ? "✨ AI 数量提取完成！" : "⚠️ 未能识别出色号。");
    } catch (err) { 
        showToast("⚠️ 提取失败，请确认 API Key 是否正确配置。");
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
      if (itemsToDeduct.length === 0) return showToast("⚠️ 没有有效的扣减项！");

      const newInventory = { ...inventory }; 
      const changes = {};
      let total = 0;
      
      itemsToDeduct.forEach(item => { 
          const currentStock = newInventory[item.id] || 0; 
          newInventory[id] = Math.max(0, currentStock - item.count); 
          changes[item.id] = -item.count; 
          total += item.count; 
      });
      
      syncInventoryData(newInventory); 
      logInventoryAction('智能扣件', `制作【${subject || '未命名'}】，消耗 ${total} 颗`, changes);
      showToast(`🎉 成功扣减库存！`);
      onClose();
  };

  return (
    <div className="fixed inset-0 z-[1000] bg-slate-900/90 flex items-center justify-center p-4 backdrop-blur-sm">
         <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 py-4 border-b bg-slate-50/50">
                <h3 className="text-lg font-bold flex items-center">
                  <ScanSearch className="w-5 h-5 mr-2 text-indigo-600" /> 智能图纸扣减
                </h3>
                <button onClick={onClose} className="text-slate-400 p-1"><X className="w-6 h-6" /></button>
            </div>
            
            <div className="flex flex-col md:flex-row flex-1 overflow-hidden min-h-0 bg-slate-50/50">
                <div className="w-full md:w-1/2 border-r flex flex-col p-6 gap-4">
                    <div className="space-y-3">
                        <label className="text-sm font-bold text-slate-800">1. 选择识别引擎</label>
                        <select value={aiProvider} onChange={e => setAiProvider(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-indigo-400 font-medium">
                            <option value="zhipu">智谱 GLM-4V</option>
                            <option value="qwen">通义千问 Qwen-VL</option>
                        </select>
                        <button onClick={runAiAnalysis} disabled={modalState.isLoading} className="w-full bg-indigo-600 text-white rounded-lg py-2.5 text-sm font-bold disabled:opacity-50 flex justify-center items-center">
                            {modalState.isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin"/> : <ScanSearch className="w-4 h-4 mr-2"/>}
                            {modalState.isLoading ? '识别中...' : '开始智能提取'}
                        </button>
                    </div>
                    <div className="flex-1 flex flex-col">
                        <p className="text-sm font-bold mb-2">2. 原图对照</p>
                        <div className="flex-1 bg-white rounded-xl border flex items-center justify-center overflow-hidden p-2">
                            <img src={initialData.imageSrc} className="max-w-full max-h-full object-contain" />
                        </div>
                    </div>
                </div>

                <div className="w-full md:w-1/2 flex flex-col bg-white p-6 relative">
                    <p className="text-sm font-bold mb-4">3. 确认色号清单</p>
                    <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-thin">
                        {modalState.hasAnalyzed && (
                            <input type="text" placeholder="作品名称 (如: 皮卡丘)" value={modalState.subject} onChange={(e) => setModalState(prev => ({...prev, subject: e.target.value}))} className="w-full bg-slate-50 border rounded-lg px-3 py-2 text-sm mb-2" />
                        )}
                        
                        {modalState.items.map((item, index) => {
                            const color = MARD_PALETTE.find(c => c.id === item.id);
                            return (
                                <div key={index} className="flex items-center gap-3 bg-slate-50 p-2 rounded-xl border group transition-all">
                                    <div className="w-10 h-10 rounded border shrink-0" style={{backgroundColor: color ? `rgb(${color.rgb.join(',')})` : '#eee'}}></div>
                                    <input type="text" value={item.id} onChange={(e) => handleItemChange(index, 'id', e.target.value)} className="w-16 bg-transparent font-bold uppercase text-sm" />
                                    <input type="number" value={item.count || ''} onChange={(e) => handleItemChange(index, 'count', e.target.value)} className="flex-1 text-center bg-white border rounded px-2 py-1 text-sm font-medium" />
                                    <button onClick={() => {
                                        const newItems = [...modalState.items]; newItems.splice(index, 1);
                                        setModalState(prev => ({...prev, items: newItems}));
                                    }} className="p-1 text-slate-400 hover:text-rose-500"><Trash2 className="w-4 h-4" /></button>
                                </div>
                            );
                        })}
                        {modalState.hasAnalyzed && (
                             <button onClick={() => setModalState(prev => ({...prev, items: [...prev.items, { id: '', count: 0 }]}))} className="w-full py-2 border-2 border-dashed rounded-xl text-slate-400 text-sm hover:bg-slate-50 transition-all">
                                <PlusCircle className="w-4 h-4 mx-auto" />
                            </button>
                        )}
                    </div>
                    
                    <div className="pt-4 flex justify-end gap-3 shrink-0">
                        <button onClick={onClose} className="px-4 py-2 text-sm font-medium border rounded-xl hover:bg-slate-50">取消</button>
                        <button onClick={confirmSmartDeduct} disabled={!modalState.hasAnalyzed} className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl text-sm font-bold shadow-lg disabled:opacity-50">执行扣减</button>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );
};

export default SmartDeductModal;