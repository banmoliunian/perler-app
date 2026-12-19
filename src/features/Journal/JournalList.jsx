import React, { useState } from 'react';
import { Calendar, PlusCircle, BookOpen, Upload, Share2, Trash2 } from 'lucide-react';

const JournalList = ({ 
  journalEntries, 
  isManualEntry, 
  setIsManualEntry,
  setPosterData,
  deleteEntry,
  journalHasMore,
  loadMoreJournals
}) => {
  const [filterTag, setFilterTag] = useState('All');

  const filteredJournals = filterTag === 'All' ? journalEntries : journalEntries.filter(entry => entry.tags && entry.tags.includes(filterTag));
  const allUsedTags = ['All', ...new Set(journalEntries.flatMap(e => e.tags || []))];

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col md:flex-row md:justify-between md:items-center border-b border-slate-200 pb-3 gap-3">
          <h3 className="text-lg md:text-xl font-bold text-slate-800 flex items-center shrink-0">
            <Calendar className="w-5 h-5 md:w-6 md:h-6 mr-2 text-indigo-500" />
            创作记录
          </h3>
          
          {journalEntries.length > 0 && (
              <div className="flex-1 flex overflow-x-auto scrollbar-none gap-2 px-1">
                 {allUsedTags.map(tag => (
                      <button
                          key={tag}
                          onClick={() => setFilterTag(tag)}
                          className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors border ${
                              filterTag === tag 
                                  ? 'bg-indigo-100 text-indigo-700 border-indigo-200 shadow-sm' 
                                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                          }`}
                      >
                          {tag === 'All' ? '全部作品' : tag}
                      </button>
                  ))}
              </div>
          )}

          {!isManualEntry && (
            <button 
               onClick={() => setIsManualEntry(true)} 
               className="flex items-center justify-center text-xs md:text-sm bg-white border border-slate-200 text-indigo-600 px-3 py-1.5 md:px-4 md:py-2 rounded-xl shadow-sm hover:bg-slate-50 transition-colors font-medium shrink-0"
            >
               <PlusCircle className="w-3.5 h-3.5 md:w-4 md:h-4 mr-1.5"/>
               手动上传
            </button>
          )}
      </div>
      
      {journalEntries.length === 0 ? (
        <div className="bg-white rounded-xl md:rounded-2xl p-8 md:p-12 text-center border border-slate-200 shadow-sm flex flex-col items-center">
          <BookOpen className="w-12 h-12 md:w-16 md:h-16 text-slate-300 mb-3 md:mb-4" />
          <p className="text-slate-700 font-medium text-base md:text-lg">还没有记录过作品哦</p>
          <p className="text-slate-500 text-xs md:text-sm mt-1.5 md:mt-2 mb-6">快去生成图纸，或者直接手动上传您的第一件作品吧！</p>
          {!isManualEntry && (
              <button 
                 onClick={() => setIsManualEntry(true)} 
                 className="flex items-center text-sm bg-indigo-600 text-white px-5 py-2.5 rounded-xl shadow-md hover:bg-indigo-700 transition-colors font-bold"
              >
                 <Upload className="w-4 h-4 mr-2"/>
                 手动上传照片
              </button>
          )}
        </div>
      ) : filteredJournals.length === 0 ? (
        <div className="text-center py-10 text-slate-400 text-sm">
            没有找到带有该标签的作品 ~
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4 md:gap-6">
           {filteredJournals.map((entry) => (
            <div key={entry.id} className="bg-white rounded-xl md:rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-shadow relative group flex flex-col">
              <div className="absolute top-2 right-2 md:top-3 md:right-3 flex gap-2 z-10">
                  <button 
                    onClick={() => setPosterData(entry)}
                    className="bg-indigo-600/90 p-1.5 md:p-2 rounded-full text-white shadow-sm hover:bg-indigo-600 hover:scale-105 backdrop-blur-sm transition-all"
                    title="生成分享海报"
                  >
                    <Share2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  </button>
                  <button 
                    onClick={() => deleteEntry(entry.id)}
                    className="bg-white/80 p-1.5 md:p-2 rounded-full text-slate-400 md:opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-white backdrop-blur-sm transition-all shadow-sm"
                    title="删除记录"
                  >
                    <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  </button>
              </div>
              
              <div className="flex h-40 md:h-48 border-b border-slate-100 shrink-0">
                <div className="w-1/2 bg-slate-50 flex flex-col items-center justify-center p-2 relative">
                   <span className="absolute top-1 left-1 md:top-2 md:left-2 bg-indigo-100/90 text-indigo-700 text-[9px] md:text-[10px] font-bold px-1.5 py-0.5 md:px-2 md:py-1 rounded backdrop-blur-sm z-10 shadow-sm">设计图</span>
                  <img src={entry.patternImage} alt="图纸" className="max-h-full object-contain mix-blend-multiply" />
                </div>
                <div className="w-1/2 bg-slate-100 relative">
                  <span className="absolute top-1 left-1 md:top-2 md:left-2 bg-indigo-500/90 text-white text-[9px] md:text-[10px] font-bold px-1.5 py-0.5 md:px-2 md:py-1 rounded backdrop-blur-sm z-10 shadow-sm">成品照</span>
                  <img src={entry.finishedImage} alt="成品" className="w-full h-full object-cover" />
                </div>
              </div>
              
              <div className="p-3 md:p-5 flex flex-col flex-1">
                <div className="flex items-center justify-between mb-2 md:mb-3">
                    <div className="flex items-center text-[10px] md:text-xs text-slate-500 font-medium">
                      <Calendar className="w-3 h-3 md:w-3.5 md:h-3.5 mr-1" />
                      {entry.date}
                    </div>
                    {entry.tags && entry.tags.length > 0 && (
                        <div className="flex gap-1 overflow-hidden">
                            {entry.tags.slice(0, 2).map(tag => (
                                <span key={tag} className="text-[9px] md:text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-medium truncate max-w-[60px]">{tag}</span>
                            ))}
                             {entry.tags.length > 2 && <span className="text-[9px] md:text-[10px] bg-slate-100 text-slate-500 px-1 py-0.5 rounded">+{entry.tags.length - 2}</span>}
                        </div>
                    )}
                </div>
                <p className="text-slate-700 text-xs md:text-sm whitespace-pre-wrap leading-relaxed line-clamp-3">
                  {entry.notes || <span className="text-slate-400 italic">没有留下文字描述~</span>}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {journalHasMore && (
        <div className="flex justify-center pt-2">
          <button
            onClick={loadMoreJournals}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 shadow-sm hover:bg-slate-50 hover:text-indigo-600 transition-colors"
          >
            加载更早的记录
          </button>
        </div>
      )}
    </div>
  );
};

export default JournalList;