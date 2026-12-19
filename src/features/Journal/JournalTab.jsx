import React, { useState, useEffect } from 'react';
import { X, Loader2, AlertCircle, Download } from 'lucide-react';
import JournalForm from './JournalForm';
import JournalList from './JournalList';
import { generatePosterNative } from '../../utils/posterExport';

const JournalTab = ({ 
  supabase, 
  roomKey, 
  journalEntries, 
  setJournalEntries, 
  showToast, 
  setDialog,
  journalHasMore,
  loadMoreJournals
}) => {
  const [isManualEntry, setIsManualEntry] = useState(false);
  const [posterData, setPosterData] = useState(null);
  const [generatedPoster, setGeneratedPoster] = useState(null);

  // 海报生成监听 [cite: 411]
  useEffect(() => { 
    if (posterData) { 
      const generate = async () => { 
        try { 
          setGeneratedPoster(await generatePosterNative(posterData)); 
        } catch (e) { 
          showToast("⚠️ 海报生成失败"); 
          setPosterData(null); 
        } 
      }; 
      generate(); 
    } else { 
      setGeneratedPoster(null); 
    } 
  }, [posterData, showToast]);

  // 下载海报触发 [cite: 412-413]
  const triggerDownload = () => { 
    if (!generatedPoster) return; 
    const link = document.createElement('a'); 
    link.download = `半墨の工作台-拼豆日常-${posterData.date}.jpg`; 
    link.href = generatedPoster; 
    link.click();
    showToast("✨ 海报已成功保存！快去分享吧~"); 
  };

  // 删除日记条目逻辑 [cite: 310-311]
  const deleteEntry = async (id) => {
    setDialog({
      message: '确定要删除这条创作记录吗？删除后无法恢复。',
      onConfirm: async () => {
        if (supabase) {
           try { 
             const { error } = await supabase.from('perler_journals').delete().eq('id', id); 
             if (error) throw error; 
             showToast("已从云端删除该记录"); 
           } catch(e) { 
             console.error("Supabase Delete error", e); 
             showToast("⚠️ 删除失败"); 
           }
        } else { 
          setJournalEntries(journalEntries.filter(entry => entry.id !== id)); 
          showToast("已删除本地记录"); 
        }
        setDialog(null);
      }
    });
  };

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-300">
      
      <JournalForm 
        isManualEntry={isManualEntry}
        setIsManualEntry={setIsManualEntry}
        supabase={supabase}
        roomKey={roomKey}
        journalEntries={journalEntries}
        setJournalEntries={setJournalEntries}
        showToast={showToast}
      />

      <JournalList 
        journalEntries={journalEntries}
        isManualEntry={isManualEntry}
        setIsManualEntry={setIsManualEntry}
        setPosterData={setPosterData}
        deleteEntry={deleteEntry}
        journalHasMore={journalHasMore}
        loadMoreJournals={loadMoreJournals}
      />

      {/* 海报预览与下载弹窗 [cite: 498-502] */}
      {posterData && (
          <div className="fixed inset-0 z-[2000] bg-slate-900/80 flex flex-col items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
             <div className="relative flex flex-col items-center w-full max-w-md h-full justify-center">
                 <button onClick={() => { setPosterData(null); setGeneratedPoster(null); }} className="absolute top-2 right-2 md:-top-12 md:-right-12 text-white hover:text-indigo-400 transition-colors z-[2001] bg-black/20 p-2 rounded-full">
                    <X className="w-6 h-6" />
                 </button>
                 {!generatedPoster ? (
                     <div className="flex flex-col items-center text-white">
                        <Loader2 className="w-12 h-12 animate-spin mb-4 text-indigo-400" />
                        <p className="font-bold tracking-widest">正在为您原生渲染高清海报...</p>
                     </div>
                 ) : (
                     <div className="flex flex-col items-center animate-in zoom-in-95 duration-300 w-full max-h-full">
                         <div className="overflow-y-auto w-full flex justify-center py-4 scrollbar-none">
                            <img src={generatedPoster} alt="分享海报" className="w-full max-w-[360px] h-auto rounded-xl shadow-2xl" />
                         </div>
                         <p className="text-white/80 text-xs mb-3 flex items-center">
                            <AlertCircle className="w-3.5 h-3.5 mr-1" /> 手机用户如无法下载，请长按图片保存
                         </p>
                         <button onClick={triggerDownload} className="w-full max-w-[360px] bg-gradient-to-r from-indigo-500 to-indigo-600 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-indigo-500/30 hover:-translate-y-0.5 transition-all flex items-center justify-center text-sm md:text-base shrink-0">
                            <Download className="w-5 h-5 mr-2" /> 立即下载海报
                         </button>
                     </div>
                 )}
             </div>
          </div>
      )}
    </div>
  );
};

export default JournalTab;