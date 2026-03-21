import React, { useState } from 'react';
import { Camera, Upload, Tag, BookOpen } from 'lucide-react';
import { PREDEFINED_TAGS } from '../../constants/colors';
import { compressImage } from '../../utils/imageUtils';

const JournalForm = ({ 
  isManualEntry, 
  setIsManualEntry, 
  supabase, 
  roomKey, 
  journalEntries, 
  setJournalEntries, 
  showToast 
}) => {
  const [draftPattern, setDraftPattern] = useState(null);
  const [formFinishedImg, setFormFinishedImg] = useState(null);
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [formNotes, setFormNotes] = useState('');
  const [formTags, setFormTags] = useState([]); 
  const [customTagInput, setCustomTagInput] = useState('');

  const handlePatternUpload = async (e) => { 
    const file = e.target.files[0]; 
    if (file) { 
      const compressedUrl = await compressImage(file); 
      setDraftPattern(compressedUrl);
    } 
  };

  const handleFinishedImageUpload = async (e) => { 
    const file = e.target.files[0];
    if (file) { 
      const compressedUrl = await compressImage(file); 
      setFormFinishedImg(compressedUrl); 
    } 
  };

  const toggleFormTag = (tag) => { 
    if (formTags.includes(tag)) { 
      setFormTags(formTags.filter(t => t !== tag)); 
    } else { 
      setFormTags([...formTags, tag]);
    } 
  };

  const addCustomTag = () => { 
    const tag = customTagInput.trim(); 
    if (tag && !formTags.includes(tag)) { 
      setFormTags([...formTags, tag]);
    } 
    setCustomTagInput(''); 
  };

  const submitJournalEntry = async () => {
    if (!draftPattern || !formFinishedImg || !roomKey) return showToast("⚠️ 请确保图纸和成品照片都已上传！");
    const newEntry = { room_key: roomKey, pattern_image: draftPattern, finished_image: formFinishedImg, date: formDate, notes: formNotes, tags: formTags };
    
    if (supabase) {
       try {
           const { error } = await supabase.from('perler_journals').insert([newEntry]);
           if (error) throw error;
           resetForm();
           showToast("🎉 记录保存成功！(已同步至云端)");
       } catch(e) { 
           console.error("Supabase Save error:", e);
           showToast("⚠️ 云端保存失败，请检查数据库是否增加了 tags 字段"); 
       }
    } else {
       const localEntry = { id: Date.now().toString(), roomKey: roomKey, patternImage: draftPattern, finishedImage: formFinishedImg, date: formDate, notes: formNotes, tags: formTags, createdAt: Date.now() };
       setJournalEntries([localEntry, ...journalEntries]);
       resetForm();
       showToast("🎉 保存成功！(当前为本地模式)");
    }
  };

  const resetForm = () => {
    setDraftPattern(null); 
    setFormFinishedImg(null); 
    setFormNotes(''); 
    setFormTags([]); 
    setIsManualEntry(false);
  };

  if (!draftPattern && !isManualEntry) return null;

  return (
    <div className="bg-white p-4 md:p-6 rounded-xl md:rounded-2xl shadow-md border border-slate-200 relative overflow-hidden animate-in zoom-in-95 duration-200">
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-400 to-violet-500"></div>
      <h2 className="text-lg md:text-xl font-bold text-slate-800 mb-4 md:mb-6 flex items-center">
        <Camera className="w-5 h-5 md:w-6 md:h-6 mr-2 text-indigo-500" />
        {isManualEntry ? '记录拼豆作品' : '记录新完成的拼豆'}
      </h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8">
        <div className="space-y-4">
          <div>
            <label className="text-xs md:text-sm font-medium text-slate-700 flex justify-between">
              <span>{isManualEntry ? '上传设计图纸' : '设计图纸'}</span>
              {isManualEntry && draftPattern && (
                 <button onClick={() => setDraftPattern(null)} className="text-indigo-500 hover:text-indigo-700">重新上传</button>
              )}
            </label>
            {!draftPattern ? (
              <label className="mt-1.5 md:mt-2 flex flex-col items-center justify-center w-full h-40 md:h-48 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <Upload className="w-6 h-6 md:w-8 md:h-8 text-slate-400 mb-1.5 md:mb-2" />
                <p className="text-xs md:text-sm text-slate-500">点击上传图纸</p>
                <input type="file" className="hidden" accept="image/*" onChange={handlePatternUpload} />
              </label>
            ) : (
              <div className="mt-1.5 md:mt-2 bg-slate-50 p-2 rounded-xl border border-slate-200 flex items-center justify-center h-40 md:h-48 overflow-hidden">
                <img src={draftPattern} alt="图纸草稿" className="max-h-full object-contain drop-shadow-sm rounded" />
              </div>
            )}
           </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs md:text-sm font-medium text-slate-700 flex justify-between">
              <span>上传实物成品照</span>
              {formFinishedImg && (
                <button onClick={() => setFormFinishedImg(null)} className="text-indigo-500 hover:text-indigo-700">重新上传</button>
              )}
            </label>
            {!formFinishedImg ? (
              <label className="mt-1.5 md:mt-2 flex flex-col items-center justify-center w-full h-40 md:h-48 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <Camera className="w-6 h-6 md:w-8 md:h-8 text-slate-400 mb-1.5 md:mb-2" />
                <p className="text-xs md:text-sm text-slate-500">点击拍摄或上传</p>
                <input type="file" className="hidden" accept="image/*" onChange={handleFinishedImageUpload} />
              </label>
            ) : (
              <div className="mt-1.5 md:mt-2 h-40 md:h-48 rounded-xl overflow-hidden border border-slate-200 relative group bg-black/5 flex items-center justify-center">
                <img src={formFinishedImg} alt="成品" className="max-h-full object-contain" />
              </div>
            )}
          </div>
        </div>
        
        <div className="md:col-span-2 flex flex-col gap-4">
            <div>
              <label className="text-xs md:text-sm font-medium text-slate-700 mb-2 flex items-center">
                 <Tag className="w-4 h-4 mr-1" /> 添加作品标签
              </label>
              <div className="flex flex-wrap gap-2 items-center">
                  {PREDEFINED_TAGS.map(tag => (
                      <button
                          key={tag}
                          onClick={() => toggleFormTag(tag)}
                           className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                              formTags.includes(tag) ? 'bg-indigo-500 text-white border-indigo-500 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'
                          }`}
                       >
                          {tag}
                      </button>
                 ))}
                  <div className="flex items-center bg-white border border-slate-200 rounded-full px-3 py-1 overflow-hidden focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-400 ml-1">
                      <span className="text-slate-400 text-xs mr-1">+</span>
                       <input 
                          type="text" 
                          placeholder="自定义标签..."
                          value={customTagInput}
                          onChange={(e) => setCustomTagInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomTag(); } }}
                          className="w-20 md:w-24 text-xs focus:outline-none bg-transparent text-slate-700"
                      />
                  </div>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-4 md:gap-8">
                <div className="flex-1 order-2 md:order-1">
                  <label className="text-xs md:text-sm font-medium text-slate-700 mb-1 block">创作心得 / 备忘录</label>
                  <textarea 
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="记录一下这次的创作心得，比如：耗时3小时，颜色搭配很满意..."
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 md:px-4 md:py-3 text-xs md:text-sm focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 min-h-[80px] md:min-h-[100px] resize-y"
                  />
                </div>
                <div className="w-full md:w-48 order-1 md:order-2 shrink-0">
                  <label className="text-xs md:text-sm font-medium text-slate-700 mb-1 block">完成日期</label>
                  <input 
                    type="date" 
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs md:text-sm focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400"
                 />
                </div>
            </div>
        </div>
      </div>

       <div className="mt-5 md:mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3 border-t border-slate-100 pt-4">
        <button 
          onClick={resetForm}
          className="w-full sm:w-auto px-6 py-2.5 md:py-2.5 rounded-xl border border-slate-300 text-slate-600 font-medium hover:bg-slate-100 transition-colors text-sm md:text-base"
        >
          取消
        </button>
        <button 
          onClick={submitJournalEntry}
          disabled={!formFinishedImg || !draftPattern}
          className="w-full sm:w-auto px-8 py-2.5 md:py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium hover:from-indigo-600 hover:to-violet-700 shadow-md shadow-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center text-sm md:text-base"
        >
          <BookOpen className="w-4 h-4 mr-2" />
          保存创作记录
        </button>
      </div>
    </div>
  );
};

export default JournalForm;