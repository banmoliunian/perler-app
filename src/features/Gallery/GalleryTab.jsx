import React, { useState, useEffect, useCallback, useMemo } from 'react';
// 🚀 新增引入 Pencil (画笔) 和 Trash2 (垃圾桶) 图标
import { Heart, Download, Globe, Loader2, Sparkles, Pencil, Trash2, X } from 'lucide-react';
import { exportDiyPosterNative } from '../../utils/diyExport';
import { MARD_PALETTE } from '../../constants/colors';

// 🚀 新增接收 roomKey 和 onSwitchToDiy 属性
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

    // === 🚀 功能 1：编辑我的作品 ===
    const handleEdit = (item) => {
        const draft = { w: item.board_size.w, h: item.board_size.h, grid: item.grid_data };
        localStorage.setItem('perler-diy-draft', JSON.stringify(draft));
        showToast("✨ 图纸已就绪，准备继续创作！");
        onSwitchToDiy();
    };

    // === 🚀 功能 2：删除我的作品 ===
    const handleDeleteRequest = (item) => {
        if (deletingId) return; // 防止重复点击
        setDialog({
            message: `⚠️ 确定要从广场删除作品《${item.title}》吗？\n\n删除后，其他用户将不再能看到或下载这份图纸。`,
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
            showToast("🗑️ 作品已成功从图纸广场移除");
        } catch (e) {
            console.error(e);
            showToast("⚠️ 删除失败，请重试");
        } finally {
            setDeletingId(null);
        }
    };

    const ActionButton = ({ id, icon: Icon, title, onClick, disabled, className }) => (
        <button 
            onClick={onClick} 
            disabled={disabled}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:scale-100 ${className}`}
            title={title}
        >
            <Icon className="w-4 h-4" />
            <span>{title}</span>
        </button>
    );

    return (
        <div className="animate-in fade-in duration-300 relative min-h-[60vh]">
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 md:mb-8 bg-white p-4 md:p-6 rounded-2xl md:rounded-3xl shadow-sm border border-slate-200 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full -mr-10 -mt-10 blur-xl"></div>
                <div className="absolute bottom-0 left-0 w-24 h-24 bg-purple-50 rounded-full -ml-8 -mb-8 blur-lg opacity-80"></div>
                
                <div className="flex items-center gap-3 relative z-10">
                    <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2.5 md:p-3 rounded-xl shadow-lg shadow-indigo-200 transform rotate-[-2deg]">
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
                 <div className="text-center py-20 bg-white rounded-3xl border border-rose-200 border-dashed animate-in fade-in">
                    <X className="w-12 h-12 text-rose-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-rose-600">广场已锁定</h3>
                    <p className="text-sm text-rose-400 mt-2 max-w-xs mx-auto">当前处于离线模式，连接项目云端后端后即可访问丰富的图纸资源</p>
                </div>
            ) : isLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4 opacity-70" />
                    <p className="text-slate-500 font-medium tracking-widest animate-pulse">正在连接云端广场...</p>
                </div>
            ) : galleryItems.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 border-dashed animate-in fade-in zoom-in-95">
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
                            <div key={item.id} className="break-inside-avoid bg-white rounded-2xl shadow-sm hover:shadow-2xl transition-all duration-300 border border-slate-100 overflow-hidden group flex flex-col relative animate-in zoom-in-95">
                                
                                {/* 封面的图片区域 */}
                                <div className="w-full bg-slate-50 relative overflow-hidden group-hover:bg-slate-100 transition-colors">
                                    <img 
                                        src={item.cover_url} 
                                        alt={item.title} 
                                        className="w-full h-auto object-contain transform group-hover:scale-105 transition-transform duration-500" 
                                        style={{ imageRendering: 'pixelated', maxHeight: '300px' }}
                                    />
                                    
                                    {/* 🚀 方案 2.1：PC端 (md 以上) 保持悬浮蒙版 */}
                                    <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:md:opacity-100 transition-opacity duration-300 hidden md:flex items-center justify-center gap-2 backdrop-blur-[2px] z-10 p-4">
                                        <ActionButton id="download" icon={Download} title="获取图纸" onClick={() => handleDownload(item)} disabled={isExporting} className="bg-white/95 text-indigo-600 hover:bg-white" />
                                        {isOwner && <ActionButton id="edit" icon={Pencil} title="编辑" onClick={() => handleEdit(item)} className="bg-white/95 text-purple-600 hover:bg-white" />}
                                        {isOwner && <ActionButton id="delete" icon={Trash2} title="删除" onClick={() => handleDeleteRequest(item)} disabled={isDeleting} className="bg-white/95 text-rose-600 hover:bg-white" />}
                                    </div>
                                    
                                    {/* 🚀 方案 2.2：移动端删除和编辑，采用顶部悬浮徽章，更小巧，下载按钮留在底部 */}
                                    <div className="absolute top-2 right-2 flex gap-1 z-10 md:hidden">
                                        {isOwner && (
                                            <button onClick={() => handleDeleteRequest(item)} disabled={isDeleting} className="p-1.5 bg-white/90 text-rose-500 rounded-lg shadow-md active:scale-95 disabled:opacity-50">
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                        {isOwner && (
                                            <button onClick={() => handleEdit(item)} className="p-1.5 bg-white/90 text-indigo-600 rounded-lg shadow-md active:scale-95">
                                                <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* 卡片信息与底部操作区 */}
                                <div className="p-4 flex flex-col gap-2 relative z-[1]">
                                    <h3 className="font-bold text-slate-800 text-sm md:text-base line-clamp-1 group-hover:text-indigo-700 transition-colors">{item.title}</h3>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] md:text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-md line-clamp-1 max-w-[65%] shrink">
                                            作者: {item.author}
                                        </span>
                                        <button 
                                            onClick={() => handleLike(item)} 
                                            className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-500 transition-colors bg-rose-50/50 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg shrink-0"
                                        >
                                            <Heart className={`w-3.5 h-3.5 ${item.likes > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
                                            <span>{item.likes}</span>
                                        </button>
                                    </div>
                                    
                                    {/* 🚀 移动端底部按钮栏 */}
                                    <div className="mt-2 pt-2 border-t border-slate-100 flex gap-2 md:hidden">
                                        <button 
                                            onClick={() => handleDownload(item)} 
                                            disabled={isExporting}
                                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-indigo-500 text-white rounded-lg text-xs font-bold active:scale-95 disabled:opacity-50 transition-colors"
                                        >
                                            {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin"/> : <Download className="w-3.5 h-3.5"/>}
                                            {isExporting ? "生成中..." : "获取高清图纸"}
                                        </button>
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