import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Heart, Download, Globe, Loader2, Sparkles, Pencil, Trash2, X } from 'lucide-react';
import { exportDiyPosterNative } from '../../utils/diyExport';
import { MARD_PALETTE } from '../../constants/colors';

export default function GalleryTab({ supabase, roomKey, showToast, onSwitchToDiy, setDialog }) {
    const [galleryItems, setGalleryItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [exportingId, setExportingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);

    const isOffline = useMemo(() => !supabase, [supabase]);

    const fetchGallery = useCallback(async () => {
        if (isOffline) {
            setIsLoading(false);
            setGalleryItems([]);
            return;
        }
        setIsLoading(true);
        try {
            const { data, error } = await supabase
                .from('perler_gallery')
                .select('*')
                .order('created_at', { ascending: false });
            
            if (error) throw error;
            setGalleryItems(data || []);
        } catch (e) {
            console.error(e);
            showToast("⚠️ 获取广场图纸失败");
        } finally {
            setIsLoading(false);
        }
    }, [isOffline, supabase, showToast]);

    useEffect(() => { fetchGallery(); }, [fetchGallery]);

    const handleLike = async (item) => {
        if (isOffline) return showToast("⚠️ 离线模式无法点赞");
        setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: (i.likes || 0) + 1 } : i));
        try {
            const { error } = await supabase.from('perler_gallery').update({ likes: (item.likes || 0) + 1 }).eq('id', item.id);
            if (error) throw error;
        } catch (e) {
            setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: item.likes || 0 } : i));
            showToast("⚠️ 点赞失败");
        }
    };

    const handleDownload = async (item) => {
        setExportingId(item.id);
        showToast("⏳ 正在为您生成高清图纸...");
        try {
            const grid = item.grid_data;
            const boardSize = item.board_size;
            const colorUsage = {};
            let totalBeads = 0;
            grid.forEach(row => { row.forEach(cell => { if (cell && cell.id) { colorUsage[cell.id] = (colorUsage[cell.id] || 0) + 1; totalBeads++; } }); });
            const colorStats = Object.keys(colorUsage).map(id => {
                const colorObj = MARD_PALETTE.find(c => c.id === id);
                return { id, count: colorUsage[id], rgb: colorObj ? colorObj.rgb : [0,0,0] };
            }).sort((a, b) => b.count - a.count);

            const { posterDataUrl } = await exportDiyPosterNative({
                grid, boardSize, colorStats, totalBeads, 
                title: item.title, author: item.author, date: new Date(item.created_at).toLocaleDateString()
            });

            const link = document.createElement('a');
            link.download = `[广场图纸] ${item.title}.png`;
            link.href = posterDataUrl; 
            link.click();
            showToast("🎉 图纸下载成功！");
        } catch (e) {
            console.error(e);
            showToast("⚠️ 图纸生成失败");
        } finally {
            setExportingId(null);
        }
    };

    const handleEdit = (item) => {
        const draft = { w: item.board_size.w, h: item.board_size.h, grid: item.grid_data };
        localStorage.setItem('perler-diy-draft', JSON.stringify(draft));
        showToast("✨ 图纸已就绪，准备继续创作！");
        onSwitchToDiy();
    };

    const handleDeleteRequest = (item) => {
        if (deletingId) return;
        setDialog({
            message: `⚠️ 确定要从广场删除作品《${item.title}》吗？\n\n此操作将永久删除云端图片及数据记录，且无法撤销。`,
            customButtons: [
                { text: '取消', onClick: () => setDialog(null), className: 'px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors' },
                { text: '确认物理删除', onClick: () => { handlePerformDelete(item); setDialog(null); }, className: 'px-4 py-2 rounded-xl bg-rose-500 text-white hover:bg-rose-600 text-sm font-bold shadow-md' }
            ]
        });
    };

    // 🚀 核心逻辑更新：双重删除 (Storage + DB)
    const handlePerformDelete = async (item) => {
        setDeletingId(item.id);
        showToast("⏳ 正在执行物理删除...");
        try {
            // 1. 从 URL 解析文件路径
            // URL 格式: https://.../storage/v1/object/public/gallery/FILENAME.png
            const urlParts = item.cover_url.split('/');
            const fileName = urlParts[urlParts.length - 1];

            if (fileName) {
                // 2. 删除 Storage 中的文件
                const { error: storageError } = await supabase.storage
                    .from('gallery')
                    .remove([fileName]);
                
                if (storageError) console.warn("Storage delete warn:", storageError.message);
            }

            // 3. 删除数据库记录
            const { error: dbError } = await supabase
                .from('perler_gallery')
                .delete()
                .eq('id', item.id);
            
            if (dbError) throw dbError;

            setGalleryItems(prev => prev.filter(i => i.id !== item.id));
            showToast("🗑️ 作品及附件已彻底删除");
        } catch (e) {
            console.error("Delete Exception:", e);
            showToast(`⚠️ 删除失败: ${e.message}`);
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="animate-in fade-in duration-300 relative min-h-[60vh] pb-10">
            {/* 顶部标题栏保持不变 */}
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 md:mb-8 bg-white p-4 md:p-6 rounded-2xl md:rounded-3xl shadow-sm border border-slate-200 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full -mr-10 -mt-10 blur-xl"></div>
                <div className="flex items-center gap-3 relative z-10">
                    <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2.5 rounded-xl shadow-lg shadow-indigo-200">
                        <Globe className="w-6 h-6 md:w-7 md:h-7 text-white" />
                    </div>
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight">图纸广场</h2>
                        <p className="text-xs md:text-sm text-slate-500 font-medium">发现创意灵感，一键获取高清施工图纸</p>
                    </div>
                </div>
                {!isOffline && (
                    <button onClick={fetchGallery} className="mt-4 md:mt-0 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 px-4 py-2 rounded-full transition-colors relative z-10">
                        刷新广场
                    </button>
                )}
            </div>

            {isOffline ? (
                 <div className="text-center py-20 bg-white rounded-3xl border border-rose-200 border-dashed animate-in fade-in">
                    <X className="w-12 h-12 text-rose-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-rose-600">广场已锁定</h3>
                    <p className="text-sm text-rose-400 mt-2">当前处于离线模式，登录后即可访问</p>
                </div>
            ) : isLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4 opacity-70" />
                    <p className="text-slate-500 font-medium tracking-widest animate-pulse">正在连接云端广场...</p>
                </div>
            ) : galleryItems.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 border-dashed">
                    <Sparkles className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-600">广场还是空的</h3>
                </div>
            ) : (
                <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
                    {galleryItems.map((item) => {
                        const isOwner = item.room_key === roomKey;
                        const isExporting = exportingId === item.id;
                        const isDeleting = deletingId === item.id;
                        
                        return (
                            <div key={item.id} className="break-inside-avoid bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 border border-slate-100 overflow-hidden flex flex-col relative animate-in zoom-in-95">
                                
                                <div className="w-full bg-slate-50 relative group">
                                    <img 
                                        src={item.cover_url} 
                                        alt={item.title} 
                                        className="w-full h-auto object-contain transform group-hover:scale-105 transition-transform duration-500" 
                                        style={{ imageRendering: 'pixelated', maxHeight: '300px' }}
                                    />
                                    
                                    {/* 🚀 PC端 (md 以上) 保持优雅的悬浮蒙版 */}
                                    <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 hidden md:flex items-center justify-center gap-2 backdrop-blur-[2px] z-10 p-4">
                                        <button onClick={() => handleDownload(item)} disabled={isExporting} className="bg-white text-indigo-600 p-2 rounded-xl shadow-lg hover:scale-110 transition-transform"><Download className="w-5 h-5"/></button>
                                        {isOwner && <button onClick={() => handleEdit(item)} className="bg-white text-indigo-600 p-2 rounded-xl shadow-lg hover:scale-110 transition-transform"><Pencil className="w-5 h-5"/></button>}
                                        {isOwner && <button onClick={() => handleDeleteRequest(item)} disabled={isDeleting} className="bg-white text-rose-500 p-2 rounded-xl shadow-lg hover:scale-110 transition-transform"><Trash2 className="w-5 h-5"/></button>}
                                    </div>
                                </div>

                                <div className="p-3 md:p-4 flex flex-col gap-2">
                                    <h3 className="font-bold text-slate-800 text-sm md:text-base line-clamp-1">{item.title}</h3>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] md:text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-md line-clamp-1 max-w-[65%]">
                                            {item.author}
                                        </span>
                                        <button 
                                            onClick={() => handleLike(item)} 
                                            className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-500 transition-colors bg-rose-50/50 hover:bg-rose-50 px-2 py-1 rounded-lg"
                                        >
                                            <Heart className={`w-3 h-3 ${item.likes > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
                                            <span>{item.likes || 0}</span>
                                        </button>
                                    </div>
                                    
                                    {/* 🚀 移动端 (md 以下) 专用操作区域：彻底可见且易点击 */}
                                    <div className="mt-2 pt-2 border-t border-slate-100 flex flex-col gap-2 md:hidden">
                                        <button 
                                            onClick={() => handleDownload(item)} 
                                            disabled={isExporting}
                                            className="w-full flex items-center justify-center gap-2 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold active:scale-95 disabled:opacity-50"
                                        >
                                            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Download className="w-3.5 h-3.5"/>}
                                            获取高清图纸
                                        </button>
                                        
                                        {isOwner && (
                                            <div className="flex gap-2 w-full">
                                                <button 
                                                    onClick={() => handleEdit(item)} 
                                                    className="flex-1 flex items-center justify-center gap-2 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold active:scale-95"
                                                >
                                                    <Pencil className="w-3.5 h-3.5"/> 编辑
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteRequest(item)} 
                                                    disabled={isDeleting}
                                                    className="flex-1 flex items-center justify-center gap-2 py-2 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold active:scale-95 disabled:opacity-50"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5"/> 删除
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}