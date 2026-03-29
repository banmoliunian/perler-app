import React, { useState, useEffect, useCallback } from 'react';
import { Heart, Download, Globe, Loader2, Sparkles } from 'lucide-react';
import { exportDiyPosterNative } from '../../utils/diyExport';
import { MARD_PALETTE } from '../../constants/colors';

export default function GalleryTab({ supabase, showToast }) {
    const [galleryItems, setGalleryItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [exportingId, setExportingId] = useState(null);

    // 1. 初始化拉取广场数据
    const fetchGallery = useCallback(async () => {
        if (!supabase) {
            setIsLoading(false);
            return showToast("⚠️ 当前处于离线单机模式，无法访问云端广场");
        }
        setIsLoading(true);
        try {
            // 按时间倒序拉取所有广场图纸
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
    }, [supabase, showToast]);

    useEffect(() => {
        fetchGallery();
    }, [fetchGallery]);

    // 2. 点赞互动功能
    const handleLike = async (item) => {
        if (!supabase) return showToast("⚠️ 离线模式无法点赞");
        
        // 乐观更新 UI，瞬间变红
        setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: i.likes + 1 } : i));
        
        try {
            const { error } = await supabase
                .from('perler_gallery')
                .update({ likes: item.likes + 1 })
                .eq('id', item.id);
            if (error) throw error;
        } catch (e) {
            // 失败则回滚
            setGalleryItems(prev => prev.map(i => i.id === item.id ? { ...i, likes: i.likes } : i));
            showToast("⚠️ 点赞失败");
        }
    };

    // 3. 核心功能：重组数据并导出别人的图纸海报
    const handleDownload = async (item) => {
        setExportingId(item.id);
        showToast("⏳ 正在为您生成高清图纸，请稍候...");
        
        try {
            const grid = item.grid_data;
            const boardSize = item.board_size;
            
            // 在内存中实时重新计算 colorStats 和 totalBeads
            const colorUsage = {};
            let totalBeads = 0;
            grid.forEach(row => {
                row.forEach(cell => {
                    if (cell && cell.id) {
                        colorUsage[cell.id] = (colorUsage[cell.id] || 0) + 1;
                        totalBeads++;
                    }
                });
            });
            const colorStats = Object.keys(colorUsage).map(id => {
                const colorObj = MARD_PALETTE.find(c => c.id === id);
                return { id, count: colorUsage[id], rgb: colorObj ? colorObj.rgb : [0,0,0] };
            }).sort((a, b) => b.count - a.count);

            const dateStr = new Date(item.created_at).toLocaleDateString();

            // 复用 DIY 画板的海报生成算法
            const { posterDataUrl } = await exportDiyPosterNative({
                grid, boardSize, colorStats, totalBeads, 
                title: item.title, author: item.author, date: dateStr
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

    return (
        <div className="animate-in fade-in duration-300 relative min-h-[60vh]">
            <div className="flex flex-col md:flex-row justify-between items-center mb-6 md:mb-8 bg-white p-4 md:p-6 rounded-2xl md:rounded-3xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3">
                    <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-2.5 rounded-xl shadow-lg shadow-indigo-200">
                        <Globe className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-slate-800">图纸广场</h2>
                        <p className="text-xs md:text-sm text-slate-500 font-medium">发现灵感，下载社区大神的开源图纸</p>
                    </div>
                </div>
                <button onClick={fetchGallery} className="mt-4 md:mt-0 text-sm font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-full transition-colors">
                    刷新广场
                </button>
            </div>

            {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20">
                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4" />
                    <p className="text-slate-500 font-medium tracking-widest animate-pulse">正在连接云端广场...</p>
                </div>
            ) : galleryItems.length === 0 ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 border-dashed">
                    <Sparkles className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                    <h3 className="text-lg font-bold text-slate-600">广场还是空的</h3>
                    <p className="text-sm text-slate-400 mt-2">快去 DIY 画板发布你的第一幅杰作吧！</p>
                </div>
            ) : (
                /* 🚀 核心瀑布流布局：利用 CSS columns 特性，完美自动排版 */
                <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
                    {galleryItems.map((item) => (
                        <div key={item.id} className="break-inside-avoid bg-white rounded-2xl shadow-sm hover:shadow-xl transition-all duration-300 border border-slate-100 overflow-hidden group flex flex-col relative animate-in zoom-in-95">
                            
                            {/* 纯净版封面大图 */}
                            <div className="w-full bg-slate-50 relative overflow-hidden group-hover:bg-slate-100 transition-colors">
                                <img 
                                    src={item.cover_url} 
                                    alt={item.title} 
                                    className="w-full h-auto object-contain transform group-hover:scale-105 transition-transform duration-500" 
                                    style={{ imageRendering: 'pixelated', maxHeight: '300px' }}
                                />
                                {/* 悬浮下载蒙版 */}
                                <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center backdrop-blur-[2px]">
                                    <button 
                                        onClick={() => handleDownload(item)}
                                        disabled={exportingId === item.id}
                                        className="bg-white/95 text-indigo-600 font-bold px-4 py-2 rounded-xl shadow-lg flex items-center hover:bg-white hover:scale-105 transition-all disabled:opacity-50 disabled:scale-100"
                                    >
                                        {exportingId === item.id ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                        {exportingId === item.id ? '生成中...' : '获取图纸'}
                                    </button>
                                </div>
                            </div>

                            {/* 卡片信息区 */}
                            <div className="p-4 flex flex-col gap-2">
                                <h3 className="font-bold text-slate-800 text-sm md:text-base line-clamp-1">{item.title}</h3>
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] md:text-xs font-medium text-slate-500 bg-slate-100 px-2 py-1 rounded-md line-clamp-1 max-w-[60%]">
                                        作者: {item.author}
                                    </span>
                                    <button 
                                        onClick={() => handleLike(item)} 
                                        className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-500 transition-colors bg-rose-50/50 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg"
                                    >
                                        <Heart className={`w-3.5 h-3.5 ${item.likes > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
                                        <span>{item.likes}</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}