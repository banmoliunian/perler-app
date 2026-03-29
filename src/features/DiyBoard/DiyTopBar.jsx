import React, { useState, useMemo } from 'react';
import { 
    ChevronLeft, Image as ImageIcon, Layers, Download, 
    Grid3X3, Palette, X, Upload, SlidersHorizontal, AlertCircle,
    Undo, Redo, Globe
} from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';
import { exportDiyPosterNative } from '../../utils/diyExport';
import DiyExportModal from './DiyExportModal';
import DiyPublishModal from './DiyPublishModal';

const DiyTopBar = ({ diyHook, onExit, showToast, supabase, roomKey }) => {
    const { boardSize, grid, traceImage, setTraceImage, traceOpacity, setTraceOpacity, undo, redo, historyIndex, history } = diyHook;

    const [isStatsOpen, setIsStatsOpen] = useState(false);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [exportForm, setExportForm] = useState({ title: '未命名作品', author: '匿名创作者' });
    const [isExporting, setIsExporting] = useState(false);

    const [isPublishOpen, setIsPublishOpen] = useState(false);
    const [publishForm, setPublishForm] = useState({ title: '未命名作品', author: '匿名创作者' });
    const [isPublishing, setIsPublishing] = useState(false);

    const colorStats = useMemo(() => {
        if (!grid || grid.length === 0) return { list: [], total: 0 };
        const counts = {};
        let total = 0;
        grid.forEach(row => {
            row.forEach(cell => {
                if (cell && cell.id) {
                    counts[cell.id] = (counts[cell.id] || 0) + 1;
                    total++;
                }
            });
        });
        const statsArray = Object.keys(counts).map(id => {
            const colorObj = MARD_PALETTE.find(c => c.id === id);
            return { id, count: counts[id], rgb: colorObj ? colorObj.rgb : [200, 200, 200] };
        }).sort((a, b) => b.count - a.count);
        return { list: statsArray, total };
    }, [grid]);

    const handleTraceUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setTraceImage(event.target.result);
                showToast('✨ 拓印底图已就绪！可以调节透明度进行描边了');
            };
            reader.readAsDataURL(file);
        }
        e.target.value = null;
    };

    const handleExport = async () => {
        if (colorStats.total === 0) return showToast('⚠️ 画板是空的，画点什么再导出吧！');
        if (!exportForm.title.trim() || !exportForm.author.trim()) return showToast('⚠️ 请填写作品名称和作者！');

        setIsExporting(true);
        try {
            const { posterDataUrl, pureArtDataUrl } = await exportDiyPosterNative({
                grid, boardSize, colorStats: colorStats.list,
                totalBeads: colorStats.total, title: exportForm.title,
                author: exportForm.author, date: new Date().toLocaleDateString()
            });

            const linkPoster = document.createElement('a');
            linkPoster.download = `DIY拼豆海报-${exportForm.title}.png`;
            linkPoster.href = posterDataUrl; 
            linkPoster.click();

            setTimeout(() => {
                const linkPure = document.createElement('a');
                linkPure.download = `像素纯享图-${exportForm.title}.png`;
                linkPure.href = pureArtDataUrl;
                linkPure.click();
                
                showToast('🎉 海报与像素纯享图已同时导出成功！');
                setIsExportOpen(false);
                setIsExporting(false);
            }, 300);

        } catch (error) {
            showToast('⚠️ 导出失败，请检查浏览器内存或稍后再试');
            setIsExporting(false);
        } 
    };

    // === 🚀 修复核心逻辑：更安全的图片转换与精准的错误提示 ===
    const handlePublish = async () => {
        if (colorStats.total === 0) return showToast('⚠️ 画板是空的，不能发布空图纸哦！');
        if (!publishForm.title.trim() || !publishForm.author.trim()) return showToast('⚠️ 请填写作品名称和作者！');
        if (!supabase) return showToast('⚠️ 离线模式下无法连接到图纸广场！');

        setIsPublishing(true);
        try {
            showToast("⏳ 正在生成高清封面图...");
            // 1. 获取纯净版 Base64
            const { pureArtDataUrl } = await exportDiyPosterNative({
                grid, boardSize, colorStats: colorStats.list,
                totalBeads: colorStats.total, title: publishForm.title,
                author: publishForm.author, date: new Date().toLocaleDateString()
            });

            showToast("⏳ 正在上传图片至云端...");
            
            // 🚀 修复 1：摒弃 fetch 方案，改用原生 atob 安全转换，兼容所有移动端和 Safari
            const base64ToBlob = (base64, mime) => {
                const byteString = atob(base64.split(',')[1]);
                const ab = new ArrayBuffer(byteString.length);
                const ia = new Uint8Array(ab);
                for (let i = 0; i < byteString.length; i++) {
                    ia[i] = byteString.charCodeAt(i);
                }
                return new Blob([ab], { type: mime });
            };
            
            const blob = base64ToBlob(pureArtDataUrl, 'image/png');
            const fileName = `${roomKey}_${Date.now()}.png`;

            // 🚀 修复 2：关闭 upsert，避免复杂的 SELECT 权限检测导致报错
            const { error: uploadError } = await supabase.storage
                .from('gallery')
                .upload(fileName, blob, { contentType: 'image/png', upsert: false });

            if (uploadError) {
                console.error("Storage Error:", uploadError);
                throw new Error(`图片上传失败 (${uploadError.message})，请检查 Storage 权限配置`);
            }

            // 4. 获取网络公开链接
            const { data: publicUrlData } = supabase.storage
                .from('gallery')
                .getPublicUrl(fileName);

            showToast("⏳ 正在发布图纸数据...");
            // 5. 写入数据库
            const newEntry = {
                room_key: roomKey, // <--- 🚀 唯一新增的一行：绑定作者真实身份
                title: publishForm.title,
                author: publishForm.author,
                cover_url: publicUrlData.publicUrl,
                grid_data: grid,
                board_size: boardSize,
            };

            const { error: insertError } = await supabase.from('perler_gallery').insert([newEntry]);
            if (insertError) {
                console.error("DB Insert Error:", insertError);
                throw new Error(`数据写入失败 (${insertError.message})，请检查数据库 RLS 权限`);
            }

            showToast('🎉 发布成功！快去图纸广场看看你的杰作吧！');
            setIsPublishOpen(false);
            setPublishForm({ title: '未命名作品', author: '匿名创作者' }); 
        } catch (error) {
            console.error("Publish Exception:", error);
            // 🚀 修复 3：将具体的错误抛给 Toast，不再盲猜网络错误
            showToast(`⚠️ ${error.message || '发布失败，网络连接异常'}`);
        } finally {
            setIsPublishing(false);
        }
    };

    const canUndo = historyIndex > 0;
    const canRedo = historyIndex < history.length - 1;

    return (
        <div className="h-14 md:h-16 bg-white border-b border-slate-200 flex items-center justify-between px-2 md:px-6 shadow-sm shrink-0 z-30 relative">
            
            <div className="flex items-center gap-1 md:gap-4">
                <button onClick={onExit} className="p-1.5 md:p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 rounded-full transition-colors flex items-center">
                    <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
                </button>
                <div className="hidden lg:flex flex-col">
                    <span className="font-bold text-slate-800 text-sm md:text-base flex items-center tracking-wide">
                        <Palette className="w-4 h-4 mr-1.5 text-indigo-500" /> DIY 自由画板
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium tracking-wider">
                        尺寸: {boardSize.w} × {boardSize.h}
                    </span>
                </div>
            </div>

            <div className="flex-1 flex justify-center items-center px-1 md:px-2 max-w-[180px] sm:max-w-xs md:max-w-sm">
                <div className="flex items-center gap-1 md:gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 md:px-3 shadow-inner w-full">
                    {!traceImage ? (
                        <label className="flex-1 flex items-center justify-center gap-1 text-[10px] md:text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer py-1">
                            <Upload className="w-3.5 h-3.5 md:w-4 md:h-4" /> <span className="hidden sm:inline">导入拓印底图</span><span className="sm:hidden">传底图</span>
                            <input type="file" className="hidden" accept="image/*" onChange={handleTraceUpload} />
                        </label>
                    ) : (
                        <div className="flex flex-1 items-center gap-1 md:gap-3">
                            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500 shrink-0 hidden sm:block" /> 
                            <input type="range" min="0.1" max="1" step="0.1" value={traceOpacity} onChange={e => setTraceOpacity(Number(e.target.value))} className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" />
                            <button onClick={() => setTraceImage(null)} className="text-slate-400 hover:text-rose-500 p-0.5 md:p-1 rounded-full shrink-0"><X className="w-3.5 h-3.5 md:w-4 md:h-4" /></button>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-1 md:gap-3">
                <div className="flex bg-slate-100 rounded-xl p-0.5 border border-slate-200 mr-1 md:mr-2">
                    <button onClick={undo} disabled={!canUndo} className={`p-1 md:p-1.5 rounded-lg transition-colors ${canUndo ? 'text-slate-600 hover:bg-white hover:shadow-sm' : 'text-slate-300 cursor-not-allowed'}`}><Undo className="w-4 h-4 md:w-5 md:h-5" /></button>
                    <button onClick={redo} disabled={!canRedo} className={`p-1 md:p-1.5 rounded-lg transition-colors ${canRedo ? 'text-slate-600 hover:bg-white hover:shadow-sm' : 'text-slate-300 cursor-not-allowed'}`}><Redo className="w-4 h-4 md:w-5 md:h-5" /></button>
                </div>

                <button onClick={() => setIsStatsOpen(true)} className="flex items-center gap-1.5 px-2 md:px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors border border-slate-200 shadow-sm">
                    <Layers className="w-4 h-4 text-indigo-500" /> <span className="hidden lg:inline">用料</span>
                </button>

                <button onClick={() => setIsPublishOpen(true)} className="flex items-center gap-1.5 px-2 md:px-3 py-1.5 bg-pink-50 text-pink-600 border border-pink-200 hover:bg-pink-100 hover:border-pink-300 rounded-xl text-xs md:text-sm font-bold transition-all shadow-sm">
                    <Globe className="w-4 h-4" /> <span className="hidden sm:inline">发布</span>
                </button>
                
                <button onClick={() => setIsExportOpen(true)} className="flex items-center gap-1.5 px-2 md:px-4 py-1.5 md:py-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl text-xs md:text-sm font-bold shadow-md hover:-translate-y-0.5 transition-all">
                    <Download className="w-4 h-4" /> <span className="hidden lg:inline">导出</span>
                </button>
            </div>

            {isStatsOpen && (
                <div className="absolute top-[110%] right-4 w-72 md:w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in slide-in-from-top-2 z-50">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                        <span className="font-bold text-slate-800 flex items-center text-sm"><Grid3X3 className="w-4 h-4 mr-1.5 text-indigo-500" /> 用料实时统计</span>
                        <button onClick={() => setIsStatsOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5"/></button>
                    </div>
                    <div className="p-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
                        {colorStats.total === 0 ? <div className="text-center py-6 text-slate-400 text-sm">画布空空如也~</div> : (
                            <div className="space-y-2">
                                <div className="flex justify-between text-xs font-bold text-slate-500 mb-3 px-1"><span>总计用豆</span><span className="text-indigo-600">{colorStats.total} 颗</span></div>
                                {colorStats.list.map(color => (
                                    <div key={color.id} className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded-xl border border-slate-100">
                                        <div className="flex items-center"><span className="w-4 h-4 rounded-full mr-2 shadow-inner border border-slate-200" style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }} /><span className="text-slate-700 font-bold">{color.id}</span></div>
                                        <span className="font-bold text-indigo-700 bg-indigo-100/50 px-2 py-0.5 rounded">{color.count}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <DiyExportModal 
                isOpen={isExportOpen} onClose={() => setIsExportOpen(false)}
                exportForm={exportForm} setExportForm={setExportForm}
                isExporting={isExporting} handleExport={handleExport} totalBeads={colorStats.total}
            />

            <DiyPublishModal 
                isOpen={isPublishOpen} onClose={() => setIsPublishOpen(false)}
                publishForm={publishForm} setPublishForm={setPublishForm}
                isPublishing={isPublishing} handlePublish={handlePublish} totalBeads={colorStats.total}
            />
        </div>
    );
};
export default DiyTopBar;