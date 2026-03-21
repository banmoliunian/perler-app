import React, { useState, useMemo, useRef } from 'react';
import { 
    ChevronLeft, Image as ImageIcon, Layers, Download, 
    Grid3X3, Palette, X, Upload, SlidersHorizontal, AlertCircle 
} from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';
import { exportDiyPosterNative } from '../../utils/diyExport';
import DiyExportModal from './DiyExportModal';

const DiyTopBar = ({ diyHook, onExit, showToast }) => {
    const { boardSize, grid, traceImage, setTraceImage, traceOpacity, setTraceOpacity } = diyHook;

    const [isStatsOpen, setIsStatsOpen] = useState(false);
    const [isExportOpen, setIsExportOpen] = useState(false);
    
    // 导出表单状态
    const [exportForm, setExportForm] = useState({ title: '未命名作品', author: '匿名创作者' });
    const [isExporting, setIsExporting] = useState(false);

    // === 1. 实时计算用料清单 (使用 useMemo 优化性能) ===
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

    // === 2. 底图上传逻辑 ===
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

    // === 3. 执行导出逻辑 ===
    const handleExport = async () => {
        if (colorStats.total === 0) return showToast('⚠️ 画板是空的，画点什么再导出吧！');
        if (!exportForm.title.trim() || !exportForm.author.trim()) return showToast('⚠️ 请填写作品名称和作者！');

        setIsExporting(true);
        try {
            // 调用原生 Canvas 拼接逻辑 (我们将在这之后创建 utils/diyExport.js)
            const dataUrl = await exportDiyPosterNative({
                grid,
                boardSize,
                colorStats: colorStats.list,
                totalBeads: colorStats.total,
                title: exportForm.title,
                author: exportForm.author,
                date: new Date().toLocaleDateString()
            });

            // 触发下载
            const link = document.createElement('a');
            link.download = `DIY拼豆-${exportForm.title}.png`;
            link.href = dataUrl;
            link.click();
            
            showToast('🎉 高清图纸导出成功！');
            setIsExportOpen(false);
        } catch (error) {
            console.error("Export failed:", error);
            showToast('⚠️ 导出失败，请检查浏览器内存或稍后再试');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <div className="h-14 md:h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3 md:px-6 shadow-sm shrink-0 z-30 relative">
            
            {/* --- 左侧：返回与信息 --- */}
            <div className="flex items-center gap-2 md:gap-4">
                <button 
                    onClick={onExit} 
                    className="p-1.5 md:p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 rounded-full transition-colors flex items-center"
                    title="返回大厅"
                >
                    <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
                </button>
                <div className="hidden sm:flex flex-col">
                    <span className="font-bold text-slate-800 text-sm md:text-base flex items-center tracking-wide">
                        <Palette className="w-4 h-4 mr-1.5 text-indigo-500" /> DIY 自由画板
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium tracking-wider">
                        尺寸: {boardSize.w} × {boardSize.h} 像素
                    </span>
                </div>
            </div>

            {/* --- 中间：底图控制区 --- */}
            <div className="flex-1 flex justify-center items-center px-2">
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 md:px-3 shadow-inner max-w-sm w-full">
                    {!traceImage ? (
                        <label className="flex-1 flex items-center justify-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer py-1">
                            <Upload className="w-4 h-4" /> 导入拓印底图
                            <input type="file" className="hidden" accept="image/*" onChange={handleTraceUpload} />
                        </label>
                    ) : (
                        <div className="flex flex-1 items-center gap-2 md:gap-3">
                            <div className="flex items-center gap-1 text-[10px] md:text-xs font-bold text-slate-600 shrink-0">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" /> 透明度
                            </div>
                            <input 
                                type="range" min="0.1" max="1" step="0.1" 
                                value={traceOpacity} onChange={e => setTraceOpacity(Number(e.target.value))} 
                                className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-500" 
                                title="调节底图透明度"
                            />
                            <button onClick={() => setTraceImage(null)} className="text-slate-400 hover:text-rose-500 p-1 rounded-full shrink-0" title="移除底图">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* --- 右侧：操作按钮 --- */}
            <div className="flex items-center gap-2 md:gap-3">
                <button 
                    onClick={() => setIsStatsOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs md:text-sm font-bold transition-colors border border-slate-200"
                >
                    <Layers className="w-4 h-4 text-indigo-500" />
                    <span className="hidden md:inline">用料清单</span>
                    <span className="bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded text-[10px] ml-1">{colorStats.total}</span>
                </button>
                <button 
                    onClick={() => setIsExportOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 md:px-4 md:py-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl text-xs md:text-sm font-bold shadow-md shadow-indigo-200 hover:-translate-y-0.5 transition-all"
                >
                    <Download className="w-4 h-4" />
                    <span className="hidden md:inline">导出作品</span>
                </button>
            </div>

            {/* ================= 弹窗 1：实时用料清单 ================= */}
            {isStatsOpen && (
                <div className="absolute top-[110%] right-4 w-72 md:w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in slide-in-from-top-2 z-50">
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex justify-between items-center">
                        <span className="font-bold text-slate-800 flex items-center text-sm">
                            <Grid3X3 className="w-4 h-4 mr-1.5 text-indigo-500" /> 用料实时统计
                        </span>
                        <button onClick={() => setIsStatsOpen(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5"/></button>
                    </div>
                    <div className="p-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
                        {colorStats.total === 0 ? (
                            <div className="text-center py-6 text-slate-400 text-sm">画布空空如也~</div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex justify-between text-xs font-bold text-slate-500 mb-3 px-1">
                                    <span>总计用豆</span>
                                    <span className="text-indigo-600">{colorStats.total} 颗</span>
                                </div>
                                {colorStats.list.map(color => (
                                    <div key={color.id} className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded-xl border border-slate-100">
                                        <div className="flex items-center">
                                            <span className="w-4 h-4 rounded-full mr-2 shadow-inner border border-slate-200" style={{ backgroundColor: `rgb(${color.rgb.join(',')})` }} />
                                            <span className="text-slate-700 font-bold">{color.id}</span>
                                        </div>
                                        <span className="font-bold text-indigo-700 bg-indigo-100/50 px-2 py-0.5 rounded">{color.count}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================= 弹窗 2：导出配置面板 ================= */}
            <DiyExportModal 
                isOpen={isExportOpen}
                onClose={() => setIsExportOpen(false)}
                exportForm={exportForm}
                setExportForm={setExportForm}
                isExporting={isExporting}
                handleExport={handleExport}
                totalBeads={colorStats.total}
            />
        </div>
    );
};

export default DiyTopBar;