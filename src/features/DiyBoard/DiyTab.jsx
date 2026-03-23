import React, { useState, useEffect } from 'react';
import { Palette, AlertCircle, FilePlus2, Brush } from 'lucide-react';
import { useDiyBoard } from '../../hooks/useDiyBoard';

import DiyTopBar from './DiyTopBar';
import DiyToolbar from './DiyToolbar';
import DiyCanvas from './DiyCanvas';

const DiyTab = ({ showToast, setDialog, openColorPicker, setTabInterceptor, setIsBottomNavHidden }) => {
    const diyHook = useDiyBoard();
    const { initGrid, saveDraft, clearDraft, boardSize, setGrid, pushHistory } = diyHook;

    const [step, setStep] = useState('setup'); 
    const [inputW, setInputW] = useState(52);
    const [inputH, setInputH] = useState(52);
    const [draftInfo, setDraftInfo] = useState(null);

    const [activeTool, setActiveTool] = useState('pen'); 
    const [activeColorId, setActiveColorId] = useState('H7'); 
    
    // === 🚀 新增：纯享版预览模式状态 ===
    const [isPreviewMode, setIsPreviewMode] = useState(false);

    useEffect(() => {
        if (setIsBottomNavHidden) {
            setIsBottomNavHidden(step === 'drawing');
        }
        return () => {
            if (setIsBottomNavHidden) setIsBottomNavHidden(false);
        };
    }, [step, setIsBottomNavHidden]);

    useEffect(() => {
        if (step === 'setup') {
            const draftStr = localStorage.getItem('perler-diy-draft');
            if (draftStr) {
                try {
                    const draft = JSON.parse(draftStr);
                    setDraftInfo(draft);
                } catch (e) {
                    clearDraft();
                    setDraftInfo(null);
                }
            } else {
                setDraftInfo(null);
            }
        }
    }, [step, clearDraft]);

    useEffect(() => {
        if (step === 'drawing' && setTabInterceptor) {
            setTabInterceptor(() => (targetTabId, proceed) => {
                const isAllEmpty = diyHook.grid.every(row => row.every(cell => cell === null));
                if (isAllEmpty) {
                    clearDraft();
                    proceed(); 
                    return;
                }

                setDialog({
                    message: '🎨 离开前请确认：\n当前画作尚未导出，是否需要保留进度？',
                    customButtons: [
                        { text: '继续画', onClick: () => setDialog(null), className: 'px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors' },
                        { text: '删除', onClick: () => { clearDraft(); proceed(); setDialog(null); showToast('🗑️ 画作已被删除'); }, className: 'px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-sm font-medium transition-colors border border-rose-200' },
                        { text: '下次继续', onClick: () => { saveDraft(); proceed(); setDialog(null); showToast('✅ 进度已为您暂存'); }, className: 'px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-sm font-bold transition-colors shadow-md shadow-indigo-200' }
                    ]
                });
            });
        } else if (setTabInterceptor) {
            setTabInterceptor(null); 
        }
        
        return () => {
            if (setTabInterceptor) setTabInterceptor(null);
        };
    }, [step, diyHook.grid, saveDraft, clearDraft, setDialog, showToast, setTabInterceptor]);

    const handleCreateNew = () => {
        if (inputW < 10 || inputW > 200 || inputH < 10 || inputH > 200) {
            return showToast("⚠️ 画板尺寸请限制在 10 ~ 200 之间，过大易导致发热卡顿");
        }
        clearDraft(); 
        initGrid(inputW, inputH);
        setStep('drawing');
    };

    const handleExit = () => {
        const isAllEmpty = diyHook.grid.every(row => row.every(cell => cell === null));
        if (isAllEmpty) {
            clearDraft();
            setStep('setup');
            return;
        }

        setDialog({
            message: '🎨 离开前请确认：\n当前画作尚未导出，是否需要保留进度？',
            customButtons: [
                { text: '取消 (继续画)', onClick: () => setDialog(null), className: 'px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors' },
                { text: '删除', onClick: () => { clearDraft(); setStep('setup'); setDialog(null); showToast('🗑️ 画作已被删除'); }, className: 'px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-sm font-medium transition-colors border border-rose-200' },
                { text: '下次继续', onClick: () => { saveDraft(); setStep('setup'); setDialog(null); showToast('✅ 进度已为您暂存'); }, className: 'px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-sm font-bold transition-colors shadow-md shadow-indigo-200' }
            ]
        });
    };

    // === 🚀 新增：一键清空画板功能（支持撤销） ===
    const handleClearCanvas = () => {
        setDialog({
            message: '⚠️ 确定要清空整张画板吗？\n\n放心，如果误删，你可以点击左上角的【撤销】随时找回刚才的画作。',
            customButtons: [
                { text: '取消', onClick: () => setDialog(null), className: 'px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors' },
                { text: '确认清空', onClick: () => { 
                    const emptyGrid = Array(boardSize.h).fill(null).map(() => Array(boardSize.w).fill(null));
                    setGrid(emptyGrid);
                    pushHistory(emptyGrid);
                    setDialog(null); 
                    showToast('✨ 画板已清空'); 
                }, className: 'px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-sm font-medium transition-colors border border-rose-200' }
            ]
        });
    };

    if (step === 'setup') {
        return (
            <div className="flex flex-col items-center justify-center py-6 md:py-12 px-4 animate-in fade-in zoom-in-95 duration-300">
                <div className="bg-white p-6 md:p-8 rounded-[2rem] shadow-xl border border-slate-200 max-w-md w-full relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-pink-400 via-purple-400 to-indigo-500"></div>
                    
                    <div className="flex justify-center mb-5 md:mb-6">
                        <div className="bg-purple-100 p-4 rounded-3xl shadow-sm border border-purple-200 transform rotate-3">
                            <Palette className="w-10 h-10 md:w-12 md:h-12 text-purple-600 -rotate-3" />
                        </div>
                    </div>
                    <h2 className="text-xl md:text-2xl font-black text-center text-slate-800 mb-2">创建 DIY 像素画板</h2>
                    <p className="text-xs md:text-sm text-slate-500 text-center mb-6 md:mb-8">自由挥洒创意，支持导入底图描边与一键导出</p>
                    
                    {draftInfo && (
                        <div className="mb-6 p-4 md:p-5 bg-indigo-50 border border-indigo-100 rounded-2xl flex flex-col items-center animate-in slide-in-from-top-4">
                            <span className="text-sm font-bold text-indigo-800 mb-1">发现未完成的画作缓存</span>
                            <span className="text-xs text-indigo-500 mb-3 font-medium tracking-wide">尺寸: {draftInfo.w} × {draftInfo.h} 像素</span>
                            <button 
                                onClick={() => {
                                    initGrid(draftInfo.w, draftInfo.h, draftInfo.grid);
                                    setStep('drawing');
                                }}
                                className="w-full py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-md shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-0.5 transition-all flex items-center justify-center text-sm"
                            >
                                <Brush className="w-4 h-4 mr-2" /> 继续未完成的作品
                            </button>
                        </div>
                    )}

                    {draftInfo && (
                        <div className="flex items-center gap-3 mb-6">
                            <div className="flex-1 h-px bg-slate-200"></div>
                            <span className="text-xs text-slate-400 font-bold tracking-widest uppercase">Or</span>
                            <div className="flex-1 h-px bg-slate-200"></div>
                        </div>
                    )}

                    <div className="space-y-6">
                        <div className="flex gap-4">
                            <div className="flex-1 space-y-2">
                                <label className="text-xs md:text-sm font-bold text-slate-700 ml-1">宽度 (颗粒)</label>
                                <input type="number" value={inputW} onChange={e=>setInputW(Number(e.target.value))} className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-2xl text-center font-black text-slate-700 text-lg focus:ring-2 focus:ring-purple-400 focus:outline-none transition-all shadow-inner" />
                            </div>
                            <div className="flex items-end pb-3.5 text-slate-300 font-black text-xl">X</div>
                            <div className="flex-1 space-y-2">
                                <label className="text-xs md:text-sm font-bold text-slate-700 ml-1">高度 (颗粒)</label>
                                <input type="number" value={inputH} onChange={e=>setInputH(Number(e.target.value))} className="w-full bg-slate-50 border border-slate-200 px-4 py-3 rounded-2xl text-center font-black text-slate-700 text-lg focus:ring-2 focus:ring-purple-400 focus:outline-none transition-all shadow-inner" />
                            </div>
                        </div>
                        
                        <div className="bg-slate-50 text-slate-500 text-xs p-3 rounded-xl flex items-start gap-2 border border-slate-200 leading-relaxed">
                            <AlertCircle className="w-4 h-4 md:w-5 md:h-5 shrink-0 mt-0.5" />
                            <span>创建新画布将覆盖旧草稿。建议画板尺寸不超过 100x100，避免产生不必要的性能负担。</span>
                        </div>

                        <button onClick={handleCreateNew} className={`w-full py-3.5 md:py-4 rounded-2xl font-bold shadow-lg transition-all flex items-center justify-center text-base md:text-lg ${draftInfo ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200' : 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white shadow-purple-500/30 hover:shadow-purple-500/50 hover:-translate-y-0.5'}`}>
                            <FilePlus2 className="w-5 h-5 mr-2" /> {draftInfo ? '直接创建新画布' : '开启全新创作'}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col absolute inset-0 bg-slate-100 z-20 animate-in fade-in duration-300 overflow-hidden">
            <DiyTopBar diyHook={diyHook} onExit={handleExit} showToast={showToast} />
            <div className="flex flex-col-reverse md:flex-row flex-1 overflow-hidden relative">
                <DiyToolbar 
                    diyHook={diyHook} 
                    activeTool={activeTool} 
                    setActiveTool={setActiveTool} 
                    activeColorId={activeColorId} 
                    setActiveColorId={setActiveColorId} 
                    openColorPicker={openColorPicker} 
                    toggleMirror={diyHook.toggleMirror}
                    isPreviewMode={isPreviewMode}          // 传入纯享模式状态
                    setIsPreviewMode={setIsPreviewMode}
                    onClearRequest={handleClearCanvas}     // 传入清空触发器
                />
                <DiyCanvas 
                    diyHook={diyHook} 
                    activeTool={activeTool} 
                    setActiveTool={setActiveTool} 
                    activeColorId={activeColorId} 
                    setActiveColorId={setActiveColorId} 
                    showGrid={!isPreviewMode}              // 纯享模式下彻底关闭网格
                    showBeadId={!isPreviewMode}            // 纯享模式下彻底关闭拼豆字母
                />
            </div>
        </div>
    );
};

export default DiyTab;