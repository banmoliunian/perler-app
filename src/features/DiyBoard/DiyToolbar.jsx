import React, { useState, useMemo } from 'react';
import { Hand, Pencil, Eraser, PaintBucket, Plus, Palette, Minus, Wand2, Focus, Pipette, FlipHorizontal, Columns2, Square, Circle, Triangle, Star, Eye, EyeOff, Trash2, Shapes, ChevronLeft } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const DiyToolbar = ({ diyHook, activeTool, setActiveTool, activeColorId, setActiveColorId, openColorPicker, toggleMirror, isPreviewMode, setIsPreviewMode, onClearRequest }) => {
    const { grid, isSymmetry, setIsSymmetry, applyStroke, triggerZoomReset } = diyHook;

    const [isShapeMenuOpen, setIsShapeMenuOpen] = useState(false);
    const [lastShape, setLastShape] = useState('shape-rect'); 

    // === 🚀 修复 2：优化历史色号排序，让当前选中的色号永远排在第一位，即插即用 ===
    const usedColorIds = useMemo(() => {
        const ids = new Set();
        if (activeColorId) ids.add(activeColorId); 
        
        if (grid && grid.length > 0) {
            grid.forEach(row => row.forEach(cell => { if (cell && cell.id) ids.add(cell.id); }));
        }
        return Array.from(ids);
    }, [grid, activeColorId]);

    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);

    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride, danger = false }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        
        let colorClasses = 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600 bg-white border border-slate-100 md:border-transparent';
        if (isActive) colorClasses = 'bg-indigo-500 text-white shadow-md border-indigo-500';
        else if (danger) colorClasses = 'text-rose-500 hover:bg-rose-50 hover:text-rose-600 bg-white border border-slate-100 md:border-transparent';

        return (
            <button 
                onClick={handleClick}
                className={`p-1.5 md:p-1.5 md:py-2 rounded-lg md:rounded-xl transition-all flex flex-col items-center justify-center shrink-0 min-w-[38px] md:w-full md:aspect-square animate-in zoom-in-95 duration-200 ${colorClasses}`}
                title={title}
            >
                <Icon className="w-4 h-4 md:w-5 md:h-5 mb-0.5 md:mb-1" />
                <span className="text-[8px] md:text-[10px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        <div className="w-full md:w-32 bg-white border-t md:border-t-0 md:border-r border-slate-200 shadow-[0_-5px_15px_rgba(0,0,0,0.03)] flex flex-col z-20 shrink-0 md:h-full md:overflow-y-auto pb-safe">
            
            {/* === 第一行：绘画工具集 + 主色块 === */}
            <div className="flex flex-row md:flex-col justify-between md:justify-start items-center p-2 border-b border-slate-100 md:border-none w-full relative">
                
                <div className="flex flex-row md:grid md:grid-cols-2 gap-1.5 md:gap-2 flex-1 justify-start md:justify-start overflow-x-auto scrollbar-none pr-2 md:pr-0 transition-all duration-300 relative">
                    {!isShapeMenuOpen ? (
                        <>
                            <ToolButton id="move" icon={Hand} title="抓手 (平移画布)" label="抓手" />
                            <ToolButton id="picker" icon={Pipette} title="吸色 (吸取画布已有颜色)" label="吸色" />
                            <ToolButton id="pen" icon={Pencil} title="画笔 (绘制像素点)" label="画笔" />
                            <ToolButton id="line" icon={Minus} title="直线 (绘制两点间直线)" label="直线" />
                            
                            <ToolButton 
                                id="shapes" 
                                icon={Shapes} 
                                title="形状工具 (再次点击展开选择形状)" 
                                label="形状" 
                                isToggle
                                isActiveOverride={activeTool.startsWith('shape-')}
                                onClickOverride={() => {
                                    if (!activeTool.startsWith('shape-')) {
                                        setActiveTool(lastShape);
                                    } else {
                                        setIsShapeMenuOpen(true);
                                    }
                                }} 
                            />
                            
                            <ToolButton id="fill" icon={PaintBucket} title="填充 (对连通区域上色)" label="填充" />
                            <ToolButton id="eraser" icon={Eraser} title="橡皮 (擦除像素点)" label="橡皮" />
                        </>
                    ) : (
                        <>
                            <ToolButton id="back" icon={ChevronLeft} title="返回主菜单" label="返回" isToggle isActiveOverride={false} onClickOverride={() => setIsShapeMenuOpen(false)} />
                            <ToolButton id="shape-rect" icon={Square} title="矩形" label="矩形" onClickOverride={() => { setActiveTool('shape-rect'); setLastShape('shape-rect'); setIsShapeMenuOpen(false); }} />
                            <ToolButton id="shape-circle" icon={Circle} title="圆形" label="圆形" onClickOverride={() => { setActiveTool('shape-circle'); setLastShape('shape-circle'); setIsShapeMenuOpen(false); }} />
                            <ToolButton id="shape-triangle" icon={Triangle} title="三角形" label="三角" onClickOverride={() => { setActiveTool('shape-triangle'); setLastShape('shape-triangle'); setIsShapeMenuOpen(false); }} />
                            <ToolButton id="shape-star" icon={Star} title="五角星" label="星形" onClickOverride={() => { setActiveTool('shape-star'); setLastShape('shape-star'); setIsShapeMenuOpen(false); }} />
                        </>
                    )}
                </div>

                <div className="w-px h-6 md:w-full md:h-px bg-slate-200 mx-1 md:my-2 shrink-0 hidden md:block"></div>

                <div className="flex justify-center shrink-0 ml-2 md:ml-0 md:w-full">
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="relative w-10 h-10 md:w-16 md:h-16 rounded-full border-[2px] md:border-[3px] shadow-sm flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                        style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1', borderColor: (activeTool === 'pen' || activeTool === 'fill' || activeTool === 'line' || activeTool?.startsWith('shape-')) ? '#4f46e5' : '#e2e8f0' }}
                    >
                        {activeColorObj ? <span className="text-[10px] md:text-sm font-black mix-blend-difference text-white/90 drop-shadow-md">{activeColorId}</span> : <Palette className="w-4 h-4 md:w-6 md:h-6 text-slate-400" />}
                    </button>
                </div>
            </div>

            {/* === 第二行：高级操作 + 历史色板 === */}
            <div className="flex flex-row md:flex-col justify-between md:justify-start items-center p-2 w-full bg-slate-50 md:bg-transparent flex-1">
                
                {/* 🚀 修复 3：统一改为 justify-start，杜绝移动端被挤出屏幕边缘的惨剧 */}
                <div className="flex flex-row md:grid md:grid-cols-2 gap-1.5 md:gap-2 flex-1 justify-start md:justify-start overflow-x-auto scrollbar-none pr-2 md:pr-0">
                    <ToolButton isToggle isActiveOverride={isSymmetry} onClickOverride={() => setIsSymmetry(!isSymmetry)} icon={Columns2} title="水平对称模式" label="对称" />
                    <ToolButton isToggle={false} isActiveOverride={false} onClickOverride={toggleMirror} icon={FlipHorizontal} title="一键镜像翻转画布" label="镜像" />
                    
                    <ToolButton isToggle isActiveOverride={isPreviewMode} onClickOverride={() => setIsPreviewMode(!isPreviewMode)} icon={isPreviewMode ? Eye : EyeOff} title={isPreviewMode ? "退出纯享预览 (显示网格与色号)" : "进入纯享预览 (隐藏网格与色号)"} label="纯享" />
                    <ToolButton isToggle={false} isActiveOverride={false} onClickOverride={onClearRequest} icon={Trash2} title="一键清空画布 (支持撤销)" label="清空" danger />
                    
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="生成包围描边" label="描边" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位视角" label="复位" />
                </div>

                <div className="w-px h-6 md:w-full md:h-px bg-slate-200 mx-2 md:my-2 shrink-0"></div>

                {/* 历史记录颜色 */}
                <div className="flex flex-row md:grid md:grid-cols-2 gap-2 md:gap-3 flex-1 justify-start md:justify-center items-center place-items-center overflow-x-auto scrollbar-none pr-1 md:pr-0">
                    {usedColorIds.map((id, index) => {
                        const colorObj = MARD_PALETTE.find(c => c.id === id);
                        if (!colorObj) return null;
                        const isSelected = id === activeColorId;
                        return (
                            <button
                                key={id}
                                onClick={() => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }}
                                // 🚀 修复 4：利用 hidden md:flex 强行让手机端只显示 3 个近期使用色块，PC端显示全部！
                                className={`w-7 h-7 md:w-full md:aspect-square rounded-full border-2 shadow-sm transition-all shrink-0 items-center justify-center ${isSelected ? 'border-indigo-500 scale-110' : 'border-slate-200 hover:scale-105 hover:border-indigo-300'} ${index >= 3 ? 'hidden md:flex' : 'flex'}`}
                                style={{ backgroundColor: `rgb(${colorObj.rgb.join(',')})` }}
                            >
                                {isSelected && <span className="text-[8px] md:text-[10px] font-black mix-blend-difference text-white/80">{id}</span>}
                            </button>
                        );
                    })}
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="w-7 h-7 md:w-full md:aspect-square rounded-full border-2 border-dashed border-slate-300 text-slate-400 hover:text-indigo-500 hover:border-indigo-400 flex items-center justify-center shrink-0 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DiyToolbar;