import React, { useMemo } from 'react';
import { Hand, Pencil, Eraser, PaintBucket, Plus, Palette, Minus, Wand2, Focus, Pipette, FlipHorizontal } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const DiyToolbar = ({ diyHook, activeTool, setActiveTool, activeColorId, setActiveColorId, openColorPicker, toggleMirror }) => {
    const { grid, isSymmetry, setIsSymmetry, applyStroke, triggerZoomReset } = diyHook;

    const usedColorIds = useMemo(() => {
        if (!grid || grid.length === 0) return [];
        const ids = new Set();
        grid.forEach(row => row.forEach(cell => { if (cell && cell.id) ids.add(cell.id); }));
        if (activeColorId) ids.add(activeColorId);
        return Array.from(ids);
    }, [grid, activeColorId]);

    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);

    // === 核心组件优化：支持响应式正方形网格 ===
    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        return (
            <button 
                onClick={handleClick}
                // 手机端为固定最小宽度(min-w-[44px])，电脑端撑满网格的一半并保持正方形(md:w-full md:aspect-square)
                className={`p-1.5 md:py-2 rounded-xl transition-all flex flex-col items-center justify-center shrink-0 min-w-[44px] md:w-full md:aspect-square ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600 bg-white border border-slate-100 md:border-transparent'}`}
                title={title}
            >
                <Icon className="w-4 h-4 md:w-5 md:h-5 mb-1" />
                <span className="text-[9px] md:text-[10px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        // 电脑端宽度加宽至 w-32 (128px)，为双列网格提供充足空间
        <div className="w-full md:w-32 bg-white border-t md:border-t-0 md:border-r border-slate-200 shadow-[0_-5px_15px_rgba(0,0,0,0.03)] md:shadow-[2px_0_10px_rgba(0,0,0,0.02)] flex flex-col z-20 shrink-0 md:h-full md:overflow-y-auto pb-safe">
            
            <div className="flex items-center justify-between w-full sm:w-auto pb-1.5 sm:pb-0 border-b border-slate-100 sm:border-none">
                <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                    <ToolBtn id="pen" icon={Pencil} title="画笔" />
                    <ToolBtn id="fill" icon={PaintBucket} title="填充" />
                    <ToolBtn id="eraser" icon={Eraser} title="橡皮" />
                    
                    <div className="w-px h-5 bg-slate-200 mx-1 shrink-0"></div>
                    
                    <button onClick={undo} disabled={!canUndo} className={`p-1.5 rounded-lg flex items-center justify-center shrink-0 ${canUndo ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-300'}`}>
                        <Undo className="w-4 h-4 md:w-5 md:h-5" />
                    </button>
                    <button onClick={redo} disabled={!canRedo} className={`p-1.5 rounded-lg flex items-center justify-center shrink-0 ${canRedo ? 'text-slate-500 hover:bg-slate-100' : 'text-slate-300'}`}>
                        <Redo className="w-4 h-4 md:w-5 md:h-5" />
                    </button>
                </div>

                {/* 颜色选择器固定在第一排最右 */}
                <button 
                    onClick={onOpenColorPicker}
                    className="w-7 h-7 md:w-9 md:h-9 rounded-full border-2 md:border-4 border-slate-100 shadow-sm flex items-center justify-center shrink-0 ml-2"
                    style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1' }}
                >
                    <span className="text-[8px] md:text-[10px] font-black mix-blend-difference text-white">
                        {activeColorObj?.id || '?'}
                    </span>
                </button>
            </div>

            {/* 下排/右侧：画布辅助工具 */}
            <div className="flex items-center justify-between w-full sm:w-auto pt-1 sm:pt-0">
                <div className="flex items-center gap-1.5">
                    <button onClick={() => setShowGrid(!showGrid)} className={`px-2 py-1.5 md:px-3 md:py-2 rounded-lg text-[10px] md:text-xs font-bold transition-colors flex items-center ${showGrid ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                        <Grid3X3 className="w-3 h-3 md:w-3.5 md:h-3.5 mr-1" /> {showGrid ? '网格开' : '网格关'}
                    </button>
                    
                    {/* === 新增：镜像按钮 === */}
                    <button onClick={toggleMirror} className="px-2 py-1.5 md:px-3 md:py-2 rounded-lg text-[10px] md:text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors flex items-center">
                        <FlipHorizontal className="w-3 h-3 md:w-3.5 md:h-3.5 mr-1" /> 镜像
                    </button>

                    <button onClick={applyStroke} className="px-2 py-1.5 md:px-3 md:py-2 rounded-lg text-[10px] md:text-xs font-bold bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors flex items-center">
                        <Wand2 className="w-3 h-3 md:w-3.5 md:h-3.5 mr-1" /> 描边
                    </button>
                </div>
                
                <button onClick={onClear} className="p-1.5 md:p-2 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors flex items-center">
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
};
export default DiyToolbar;