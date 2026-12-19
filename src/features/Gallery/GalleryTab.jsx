import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Heart, Download, Globe, Loader2, Sparkles, Pencil, Trash2, X } from 'lucide-react';
import { exportDiyPosterNative } from '../../utils/diyExport';
import { MARD_PALETTE } from '../../constants/colors';

const GALLERY_PAGE = 24;

export default function GalleryTab({ supabase, roomKey, showToast, onSwitchToDiy, setDialog }) {
    const [galleryItems, setGalleryItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [exportingId, setExportingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [galleryHasMore, setGalleryHasMore] = useState(false);
    const limitRef = useRef(GALLERY_PAGE);

    const isOffline = useMemo(() => !supabase, [supabase]);

    const fetchGallery = useCallback(async () => {
        if (isOffline) {
            setIsLoading(false);
            setGalleryItems([]);
            setGalleryHasMore(false);
            return;
        }
        setIsLoading(true);
        try {
            const limit = limitRef.current;
            const { data, error } = await supabase
                .from('perler_gallery')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(limit);
            
            if (error) throw error;
            setGalleryItems(data || []);
            setGalleryHasMore((data || []).length >= limit);
        } catch (e) {
            console.error(e);
            showToast("⚠️ 获取广场图纸失败");
        } finally {
            setIsLoading(false);
        }
    }, [isOffline, supabase, showToast]);

    const loadMoreGallery = useCallback(() => {
        limitRef.current += GALLERY_PAGE;
        return fetchGallery();
    }, [fetchGallery]);

    useEffect(() => { fetchGallery(); }, [fetchGallery]);

    const handleLike = async (item) => {
        if (isOffline) return showToast("⚠️ 离线模式无法点赞");
        setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: i.likes + 1 } : i));
        try {
            const { error } = await supabase.from('perler_gallery').update({ likes: item.likes + 1 }).eq('id', item.id);
            if (error) throw error;
        } catch (e) {
            setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: i.likes } : i));
            showToast("⚠️ 点赞失败");
        }
    };

    const handleDownload = async (item) => {
        setExportingId(item.id);
        showToast("⏳ 正在为您生成高清图纸，请稍候...");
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
            showToast("⚠️ 图纸生成失败，数据可能已损坏");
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
            message: `⚠️ 确定要从广场删除作品《${item.title}》吗？\n\n删除后数据将无法恢复。`,
            customButtons: [
                { text: '取消', onClick: () => setDialog(null), className: 'px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors' },
                { text: '确认删除', onClick: () => { handlePerformDelete(item); setDialog(null); }, className: 'px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-sm font-medium transition-colors border border-rose-200' }
            ]
        });
    };

    const handlePerformDelete = async (item) => {
        setDeletingId(item.id);
        showToast("⏳ 正在移除云端数据...");
        try {
            const { error } = await supabase.from('perler_gallery').delete().eq('id', item.id);
            if (error) throw error;
            setGalleryItems(prev => prev.filter(i => i.id !== item.id));
            showToast("🗑️ 作品已成功移除");
        } catch (e) {
            console.error("Delete Error:", e);
            showToast("⚠️ 删除失败，请检查数据库权限或稍后重试");
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <div className="animate-in fade-in duration-300 relative min-h-[60vh]">
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 md:mb-8 bg-white p-4 md:p-6 rounded-2xl md:rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full -mr-10 -mt-10 blur-xl"></div>
                <div className="absolute bottom-0 left-0 w-24 h-24 bg-purple-50 rounded-full -ml-8 -mb-8 blur-lg opacity-80"></div>
                
                <div className="flex items-center gap-3 relative z-10">
                    <div className="bg-gradient-to-br from-indigo-500 to-indigo-600 p-2.5 md:p-3 rounded-xl shadow-lg shadow-indigo-200 transform rotate-[-2deg]">
                        <Globe className="w-6 h-6 md:w-7 md:h-7 text-white" />
                    </div>
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-slate-800 tracking-tight">图纸广场</h2>
                        <p className="text-xs md:text-sm text-slate-500 font-medium tracking-wide">发现创意灵感，一键获取高清施工图纸</p>
                    </div>
                </div>
                {!isOffline && (
                    <button onClick={fetchGallery} className="mt-4 md:mt-0 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 px-4 py-2 rounded-full transition-colors relative z-10 shadow-sm shadow-indigo-100 active:scale-95">
                        刷新广场
                    </button>
                )}
            </div>

            {isOffline ? (
                 <div className="text-center py-20 bg-white rounded-2xl border border-rose-200 border-dashed animate-in fade-in">
                    <X className="w-12 h-12 text-rose-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-rose-600">广场已锁定</h3>
                    <p className="text-sm text-rose-400 mt-2 max-w-xs mx-auto">当前处于离线模式，连接云端后即可访问丰富的图纸资源</p>
                </div>
            ) : isLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4 opacity-70" />
                    <p className="text-slate-500 font-medium tracking-widest animate-pulse">正在连接云端广场...</p>
                </div>
            ) : galleryItems.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-2xl border border-slate-200 border-dashed animate-in fade-in zoom-in-95">
                    <Sparkles className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-600">广场还是空的</h3>
                    <p className="text-sm text-slate-400 mt-2">快去 DIY 画板发布你的第一幅杰作吧！</p>
                </div>
            ) : (
                <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
                    {galleryItems.map((item) => {
                        const isOwner = item.room_key === roomKey;
                        const isExporting = exportingId === item.id;
                        const isDeleting = deletingId === item.id;
                        
                        return (
                            <div key={item.id} className="break-inside-avoid bg-white rounded-2xl shadow-sm hover:shadow-lg transition-all duration-300 border border-slate-100 overflow-hidden flex flex-col relative animate-in zoom-in-95">
                                
                                {/* 🚀 封面的图片区域 (移除悬浮层) */}
                                <div className="w-full bg-slate-50 relative overflow-hidden transition-colors border-b border-slate-100">
                                    <img 
                                        src={item.cover_url} 
                                        alt={item.title} 
                                        className="w-full h-auto object-contain" 
                                        style={{ imageRendering: 'pixelated', maxHeight: '300px' }}
                                    />
                                    
                                    {/* 🚀 永久可见的悬浮按钮 (仅作者可见) - 放右上角 */}
                                    {isOwner && (
                                        <div className="absolute top-2 right-2 flex gap-1.5 z-10">
                                            <button 
                                                onClick={() => handleDeleteRequest(item)} 
                                                disabled={isDeleting} 
                                                className="p-2 bg-white/95 text-rose-500 hover:text-rose-600 hover:bg-white rounded-xl shadow-sm border border-slate-100 active:scale-95 disabled:opacity-50 transition-all"
                                                title="删除"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                            <button 
                                                onClick={() => handleEdit(item)} 
                                                className="p-2 bg-white/95 text-indigo-600 hover:text-indigo-700 hover:bg-white rounded-xl shadow-sm border border-slate-100 active:scale-95 transition-all"
                                                title="编辑图纸"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* 🚀 信息与底部操作区 */}
                                <div className="p-4 flex flex-col gap-3 relative z-[1]">
                                    <div>
                                        <h3 className="font-bold text-slate-800 text-sm md:text-base line-clamp-1">{item.title}</h3>
                                        <span className="text-[10px] md:text-xs font-medium text-slate-500 mt-1 block">
                                            作者: {item.author}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 mt-1">
                                        <button 
                                            onClick={() => handleLike(item)} 
                                            className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-rose-500 transition-colors bg-slate-50 hover:bg-rose-50 px-3 py-2 rounded-xl shrink-0 border border-slate-100"
                                        >
                                            <Heart className={`w-4 h-4 ${item.likes > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
                                            <span>{item.likes}</span>
                                        </button>
                                        
                                        {/* 🚀 永久可见的获取图纸按钮 */}
                                        <button 
                                            onClick={() => handleDownload(item)} 
                                            disabled={isExporting}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-100 rounded-xl text-xs md:text-sm font-bold active:scale-95 disabled:opacity-50 transition-colors"
                                        >
                                            {isExporting ? <Loader2 className="w-4 h-4 animate-spin"/> : <Download className="w-4 h-4"/>}
                                            {isExporting ? "生成中" : "获取图纸"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {!isOffline && !isLoading && galleryHasMore && galleryItems.length > 0 && (
                <div className="flex justify-center pt-6">
                    <button
                        onClick={loadMoreGallery}
                        className="px-6 py-3 rounded-xl text-xs md:text-sm font-bold text-slate-600 bg-white border border-slate-200 shadow-sm hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                    >
                        加载更多图纸
                    </button>
                </div>
            )}
        </div>
    );
}