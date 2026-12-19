import React from 'react';
import { X, Globe, AlertCircle, Loader2 } from 'lucide-react';

const DiyPublishModal = ({ 
    isOpen, onClose, publishForm, setPublishForm, isPublishing, handlePublish, totalBeads 
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-[5000] animate-in fade-in">
            <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95">
                <div className="bg-indigo-50 px-6 py-5 border-b border-indigo-100 flex justify-between items-center relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl -mr-10 -mt-10"></div>
                    <h3 className="font-black text-indigo-900 text-lg relative z-10 flex items-center">
                        <Globe className="w-5 h-5 mr-2 text-indigo-500" /> 发布到图纸广场
                    </h3>
                    <button onClick={onClose} disabled={isPublishing} className="text-slate-400 hover:text-slate-600 relative z-10 disabled:opacity-50"><X className="w-5 h-5"/></button>
                </div>
                
                <div className="p-6 space-y-4">
                    {totalBeads === 0 && (
                        <div className="bg-rose-50 text-rose-600 text-xs p-3 rounded-xl flex items-start gap-1.5 mb-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>当前画布没有任何内容，无法发布空图纸哦。</span>
                        </div>
                    )}
                    <div>
                        <label className="text-xs font-bold text-slate-700 mb-1 block ml-1">作品名称</label>
                        <input 
                            type="text" 
                            value={publishForm.title} 
                            onChange={e => setPublishForm({...publishForm, title: e.target.value})}
                            disabled={isPublishing}
                            placeholder="给作品起个响亮的标题"
                            className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-all disabled:bg-slate-100"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-700 mb-1 block ml-1">作者名称</label>
                        <input 
                            type="text" 
                            value={publishForm.author} 
                            onChange={e => setPublishForm({...publishForm, author: e.target.value})}
                            disabled={isPublishing}
                            placeholder="您想在广场展示的署名"
                            className="w-full bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-all disabled:bg-slate-100"
                        />
                    </div>
                </div>

                <div className="px-6 pb-6 flex gap-3">
                    <button onClick={onClose} disabled={isPublishing} className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors disabled:opacity-50">取消</button>
                    <button 
                        onClick={handlePublish}
                        disabled={isPublishing || totalBeads === 0}
                        className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm shadow-md shadow-indigo-200 hover:bg-indigo-700 transition-all flex justify-center items-center disabled:opacity-50"
                    >
                        {isPublishing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin"/>发布中...</> : '确认发布'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DiyPublishModal;