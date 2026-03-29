import React, { useState } from 'react';
import { Camera, Upload, Tag, BookOpen, Loader2 } from 'lucide-react';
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
  
  // 🚀 新增：提交上传的 loading 状态
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  // 🚀 核心工具函数：将预览用的 Base64 转为二进制 Blob 并上传到 Supabase Storage
  const uploadBase64ToStorage = async (base64Str, path) => {
    try {
        // 1. 将 Base64 抓取并转化为 Blob 文件对象
        const res = await fetch(base64Str);
        const blob = await res.blob();
        
        // 2. 上传到刚才在后台建好的 journals 桶里
        const { error: uploadError } = await supabase.storage
            .from('journals')
            .upload(path, blob, {
                contentType: 'image/jpeg',
                upsert: true
            });
            
        if (uploadError) throw uploadError;
        
        // 3. 获取公开的 URL 链接
        const { data: publicUrlData } = supabase.storage
            .from('journals')
            .getPublicUrl(path);
            
        return publicUrlData.publicUrl;
    } catch (err) {
        console.error("Storage upload error:", err);
        throw err;
    }
  };

  const submitJournalEntry = async () => {
    if (!draftPattern || !formFinishedImg || !roomKey) return showToast("⚠️ 请确保图纸和成品照片都已上传！");
    
    setIsSubmitting(true);

    try {
        let finalPatternUrl = draftPattern;
        let finalFinishedUrl = formFinishedImg;

        if (supabase) {
            // 🚀 如果连了云端，就把庞大的 Base64 图片扔进 Storage 桶里，换取简短的 URL
            showToast("⏳ 正在上传图片至云端...");
            const uniqueId = Date.now().toString(36) + Math.random().toString(36).substring(2, 7);
            
            // 并发上传两张图片，节省用户等待时间
            const [patternUploadUrl, finishedUploadUrl] = await Promise.all([
                uploadBase64ToStorage(draftPattern, `${roomKey}/pattern_${uniqueId}.jpg`),
                uploadBase64ToStorage(formFinishedImg, `${roomKey}/finished_${uniqueId}.jpg`)
            ]);

            finalPatternUrl = patternUploadUrl;
            finalFinishedUrl = finishedUploadUrl;

            // 把简短的 URL 存进数据库
            const newEntry = { 
                room_key: roomKey, 
                pattern_image: finalPatternUrl, 
                finished_image: finalFinishedUrl, 
                date: formDate, 
                notes: formNotes, 
                tags: formTags 
            };

            const { error } = await supabase.from('perler_journals').insert([newEntry]);
            if (error) throw error;
            
            showToast("🎉 记录保存成功！(已同步至云端)");
        } else {
            // 本地离线模式：保持原样，直接存 Base64 进 LocalStorage
            const localEntry = { 
                id: Date.now().toString(), 
                roomKey: roomKey, 
                patternImage: finalPatternUrl, 
                finishedImage: finalFinishedUrl, 
                date: formDate, 
                notes: formNotes, 
                tags: formTags, 
                createdAt: Date.now() 
            };
            setJournalEntries([localEntry, ...journalEntries]);
            showToast("🎉 保存成功！(当前为本地模式)");
        }
        
        resetForm();
    } catch (e) {
        console.error("Submission error:", e);
        showToast("⚠️ 保存失败，请检查网络或 Storage 权限设置");
    } finally {
        setIsSubmitting(false);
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
              {isManualEntry && draftPattern && !isSubmitting && (
                 <button onClick={() => setDraftPattern(null)} className="text-indigo-500 hover:text-indigo-700">重新上传</button>
              )}
            </label>
            {!draftPattern ? (
              <label className="mt-1.5 md:mt-2 flex flex-col items-center justify-center w-full h-40 md:h-48 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <Upload className="w-6 h-6 md:w-8 md:h-8 text-slate-400 mb-1.5 md:mb-2" />
                <p className="text-xs md:text-sm text-slate-500">点击上传图纸</p>
                <input type="file" className="hidden" accept="image/*" onChange={handlePatternUpload} disabled={isSubmitting} />
              </label>
            ) : (
              <div className="mt-1.5 md:mt-2 bg-slate-50 p-2 rounded-xl border border-slate-200 flex items-center justify-center h-40 md:h-48 overflow-hidden relative">
                <img src={draftPattern} alt="图纸草稿" className={`max-h-full object-contain drop-shadow-sm rounded ${isSubmitting ? 'opacity-50' : ''}`} />
              </div>
            )}
           </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs md:text-sm font-medium text-slate-700 flex justify-between">
              <span>上传实物成品照</span>
              {formFinishedImg && !isSubmitting && (
                <button onClick={() => setFormFinishedImg(null)} className="text-indigo-500 hover:text-indigo-700">重新上传</button>
              )}
            </label>
            {!formFinishedImg ? (
              <label className="mt-1.5 md:mt-2 flex flex-col items-center justify-center w-full h-40 md:h-48 border-2 border-dashed border-slate-300 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                <Camera className="w-6 h-6 md:w-8 md:h-8 text-slate-400 mb-1.5 md:mb-2" />
                <p className="text-xs md:text-sm text-slate-500">点击拍摄或上传</p>
                <input type="file" className="hidden" accept="image/*" onChange={handleFinishedImageUpload} disabled={isSubmitting} />
              </label>
            ) : (
              <div className="mt-1.5 md:mt-2 h-40 md:h-48 rounded-xl overflow-hidden border border-slate-200 relative group bg-black/5 flex items-center justify-center">
                <img src={formFinishedImg} alt="成品" className={`max-h-full object-contain ${isSubmitting ? 'opacity-50' : ''}`} />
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
                          disabled={isSubmitting}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                              formTags.includes(tag) ? 'bg-indigo-500 text-white border-indigo-500 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50'
                          } ${isSubmitting ? 'opacity-50 cursor-not-allowed' : ''}`}
                       >
                          {tag}
                      </button>
                 ))}
                  <div className={`flex items-center bg-white border border-slate-200 rounded-full px-3 py-1 overflow-hidden focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-400 ml-1 ${isSubmitting ? 'opacity-50' : ''}`}>
                      <span className="text-slate-400 text-xs mr-1">+</span>
                       <input 
                          type="text" 
                          placeholder="自定义标签..."
                          value={customTagInput}
                          onChange={(e) => setCustomTagInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomTag(); } }}
                          disabled={isSubmitting}
                          className="w-20 md:w-24 text-xs focus:outline-none bg-transparent text-slate-700 disabled:bg-transparent"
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
                    disabled={isSubmitting}
                    placeholder="记录一下这次的创作心得，比如：耗时3小时，颜色搭配很满意..."
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 md:px-4 md:py-3 text-xs md:text-sm focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 min-h-[80px] md:min-h-[100px] resize-y disabled:bg-slate-50 disabled:text-slate-400"
                  />
                </div>
                <div className="w-full md:w-48 order-1 md:order-2 shrink-0">
                  <label className="text-xs md:text-sm font-medium text-slate-700 mb-1 block">完成日期</label>
                  <input 
                    type="date" 
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs md:text-sm focus:outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-400 disabled:bg-slate-50 disabled:text-slate-400"
                 />
                </div>
            </div>
        </div>
      </div>

       <div className="mt-5 md:mt-6 flex flex-col-reverse sm:flex-row justify-end gap-3 border-t border-slate-100 pt-4">
        <button 
          onClick={resetForm}
          disabled={isSubmitting}
          className="w-full sm:w-auto px-6 py-2.5 md:py-2.5 rounded-xl border border-slate-300 text-slate-600 font-medium hover:bg-slate-100 transition-colors text-sm md:text-base disabled:opacity-50 disabled:cursor-not-allowed"
        >
          取消
        </button>
        <button 
          onClick={submitJournalEntry}
          disabled={!formFinishedImg || !draftPattern || isSubmitting}
          className="w-full sm:w-auto px-8 py-2.5 md:py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium hover:from-indigo-600 hover:to-violet-700 shadow-md shadow-indigo-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center text-sm md:text-base"
        >
          {isSubmitting ? (
             <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> 上传保存中...</>
          ) : (
             <><BookOpen className="w-4 h-4 mr-2" /> 保存创作记录</>
          )}
        </button>
      </div>
    </div>
  );
};

export default JournalForm;