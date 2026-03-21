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

    // === 修复：确保组件名正确，并进行移动端极限瘦身 ===
    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        return (
            <button 
                onClick={handleClick}
                // 手机端大幅缩小尺寸：min-w-[38px] p-1，电脑端维持正方形
                className={`p-1 md:p-1.5 md:py-2 rounded-lg md:rounded-xl transition-all flex flex-col items-center justify-center shrink-0 min-w-[38px] md:w-full md:aspect-square ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600 bg-white border border-slate-100 md:border-transparent'}`}
                title={title}
            >
                <Icon className="w-3.5 h-3.5 md:w-5 md:h-5 mb-0.5 md:mb-1" />
                <span className="text-[8px] md:text-[10px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        <div className="w-full md:w-32 bg-white border-t md:border-t-0 md:border-r border-slate-200 shadow-[0_-5px_15px_rgba(0,0,0,0.03)] md:shadow-[2px_0_10px_rgba(0,0,0,0.02)] flex flex-col z-20 shrink-0 md:h-full md:overflow-y-auto pb-safe">
            
            {/* 上半部分：基础与高级工具 (手机端第一排) */}
            <div className="flex flex-row md:flex-col gap-1 md:gap-3 p-1.5 px-2 md:p-2 md:px-3 overflow-x-auto scrollbar-none items-center md:items-stretch w-full">
                
                <div className="flex flex-row md:grid md:grid-cols-2 gap-1 md:gap-2 shrink-0 md:w-full">
                    <ToolButton id="move" icon={Hand} title="抓手" label="抓手" />
                    <ToolButton id="picker" icon={Pipette} title="吸管/取色器" label="吸色" />
                    <ToolButton id="pen" icon={Pencil} title="画笔" label="画笔" />
                    <ToolButton id="line" icon={Minus} title="直线" label="直线" />
                    <ToolButton id="fill" icon={PaintBucket} title="油漆桶" label="填充" />
                    <ToolButton id="eraser" icon={Eraser} title="橡皮擦" label="橡皮" />
                </div>

                <div className="w-px h-5 md:w-full md:h-px bg-slate-200 mx-0.5 md:my-0 shrink-0"></div>

                <div className="flex flex-row md:grid md:grid-cols-2 gap-1 md:gap-2 shrink-0 md:w-full">
                    <ToolButton isToggle isActiveOverride={isSymmetry} onClickOverride={() => setIsSymmetry(!isSymmetry)} icon={FlipHorizontal} title="水平对称模式" label="对称" />
                    {/* === 新增：一键镜像按钮 === */}
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={toggleMirror} icon={FlipHorizontal} title="一键镜像翻转画布" label="镜像" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="生成包围描边" label="描边" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位视角并居中" label="复位" />
                </div>
            </div>

            <div className="w-full h-px bg-slate-100 shrink-0 hidden md:block"></div>

            {/* 下半部分：调色盘 (手机端第二排) */}
            <div className="flex flex-row md:flex-col items-center md:items-stretch gap-1.5 md:gap-2 p-1.5 px-2 md:p-2 md:px-3 overflow-x-auto scrollbar-none w-full bg-slate-50 md:bg-transparent flex-1">
                
                <div className="flex justify-center shrink-0">
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="relative w-8 h-8 md:w-16 md:h-16 rounded-full border-[2px] md:border-[3px] shadow-inner flex items-center justify-center hover:scale-105 transition-transform"
                        style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1', borderColor: (activeTool === 'pen' || activeTool === 'fill' || activeTool === 'line') ? '#4f46e5' : '#e2e8f0' }}
                    >
                        {activeColorObj ? <span className="text-[9px] md:text-sm font-black mix-blend-difference text-white/90 drop-shadow-md">{activeColorId}</span> : <Palette className="w-3.5 h-3.5 md:w-6 md:h-6 text-slate-400" />}
                    </button>
                </div>

                <div className="w-px h-5 md:w-full md:h-px bg-slate-300 md:bg-slate-200 mx-1 md:my-2 shrink-0"></div>

                <div className="flex flex-row md:grid md:grid-cols-2 gap-1.5 md:gap-3 md:pb-4 shrink-0 w-auto md:w-full items-center place-items-center">
                    {usedColorIds.map(id => {
                        const colorObj = MARD_PALETTE.find(c => c.id === id);
                        if (!colorObj) return null;
                        const isSelected = id === activeColorId;
                        return (
                            <button
                                key={id}
                                onClick={() => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }}
                                className={`w-6 h-6 md:w-full md:aspect-square rounded-full border-2 shadow-sm transition-all shrink-0 flex items-center justify-center ${isSelected ? 'border-indigo-500 scale-110' : 'border-slate-200 hover:scale-105 hover:border-indigo-300'}`}
                                style={{ backgroundColor: `rgb(${colorObj.rgb.join(',')})` }}
                            >
                                {isSelected && <span className="text-[7px] md:text-[8px] font-black mix-blend-difference text-white/80">{id}</span>}
                            </button>
                        );
                    })}
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="w-6 h-6 md:w-full md:aspect-square rounded-full border-2 border-dashed border-slate-300 text-slate-400 hover:text-indigo-500 hover:border-indigo-400 flex items-center justify-center shrink-0 transition-colors"
                    >
                        <Plus className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DiyToolbar;