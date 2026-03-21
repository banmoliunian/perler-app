import React, { useMemo } from 'react';
import { Hand, Pencil, Eraser, PaintBucket, FlipHorizontal, Plus, Palette, Minus, Wand2, Focus } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const DiyToolbar = ({ diyHook, activeTool, setActiveTool, activeColorId, setActiveColorId, openColorPicker }) => {
    const { grid, isSymmetry, setIsSymmetry, applyStroke, triggerZoomReset } = diyHook;

    const usedColorIds = useMemo(() => {
        if (!grid || grid.length === 0) return [];
        const ids = new Set();
        grid.forEach(row => row.forEach(cell => { if (cell && cell.id) ids.add(cell.id); }));
        if (activeColorId) ids.add(activeColorId);
        return Array.from(ids);
    }, [grid, activeColorId]);

    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);

    // === 优化：修改基础工具按钮，增加 label 属性和垂直排版 ===
    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        return (
            <button 
                onClick={handleClick}
                // 调整了 padding 和 min-width，确保文字不换行且按钮不会过大
                className={`p-1.5 md:p-2 rounded-xl transition-all flex flex-col items-center justify-center shrink-0 min-w-[44px] md:min-w-[52px] ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600 bg-white border border-slate-100 md:border-transparent'}`}
                title={title}
            >
                <Icon className="w-4 h-4 md:w-5 md:h-5 mb-1" />
                <span className="text-[9px] md:text-[10px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        <div className="w-full md:w-20 bg-white border-t md:border-t-0 md:border-r border-slate-200 shadow-[0_-5px_15px_rgba(0,0,0,0.03)] md:shadow-[2px_0_10px_rgba(0,0,0,0.02)] flex flex-col z-20 shrink-0 md:h-full md:overflow-y-auto pb-safe">
            
            <div className="flex flex-row md:flex-col gap-1.5 md:gap-2 p-2 px-3 overflow-x-auto scrollbar-none items-center w-full">
                {/* 传入精简的 label 用于展示 */}
                <ToolButton id="move" icon={Hand} title="抓手" label="抓手" />
                <ToolButton id="pen" icon={Pencil} title="画笔" label="画笔" />
                <ToolButton id="line" icon={Minus} title="直线 (拖拽绘制)" label="直线" />
                <ToolButton id="fill" icon={PaintBucket} title="油漆桶" label="填充" />
                <ToolButton id="eraser" icon={Eraser} title="橡皮擦" label="橡皮" />
                
                <div className="w-px h-6 md:w-8 md:h-px bg-slate-200 mx-0.5 md:my-1 shrink-0"></div>
                
                <ToolButton isToggle isActiveOverride={isSymmetry} onClickOverride={() => setIsSymmetry(!isSymmetry)} icon={FlipHorizontal} title="水平对称模式" label="对称" />
                <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="为画面一键生成包围描边" label="描边" />
                <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位视角并居中" label="复位" />
            </div>

            <div className="w-full h-px bg-slate-100 shrink-0 hidden md:block"></div>

            <div className="flex flex-row md:flex-col items-center gap-2 p-2 px-3 overflow-x-auto scrollbar-none w-full bg-slate-50 md:bg-transparent flex-1">
                <button 
                    onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                    className="relative w-10 h-10 md:w-12 md:h-12 rounded-full border-[3px] shadow-inner flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                    style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1', borderColor: (activeTool === 'pen' || activeTool === 'fill' || activeTool === 'line') ? '#4f46e5' : '#e2e8f0' }}
                >
                    {activeColorObj ? <span className="text-[10px] md:text-xs font-black mix-blend-difference text-white/90 drop-shadow-md">{activeColorId}</span> : <Palette className="w-4 h-4 text-slate-400" />}
                </button>

                <div className="w-px h-6 md:w-8 md:h-px bg-slate-300 md:bg-slate-200 mx-1 md:my-2 shrink-0"></div>

                <div className="flex flex-row md:flex-col items-center gap-2 md:pb-4">
                    {usedColorIds.map(id => {
                        const colorObj = MARD_PALETTE.find(c => c.id === id);
                        if (!colorObj) return null;
                        const isSelected = id === activeColorId;
                        return (
                            <button
                                key={id}
                                onClick={() => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }}
                                className={`w-8 h-8 rounded-full border-2 shadow-sm transition-all shrink-0 flex items-center justify-center ${isSelected ? 'border-indigo-500 scale-110' : 'border-slate-200 hover:scale-105 hover:border-indigo-300'}`}
                                style={{ backgroundColor: `rgb(${colorObj.rgb.join(',')})` }}
                            >
                                {isSelected && <span className="text-[8px] font-black mix-blend-difference text-white/80">{id}</span>}
                            </button>
                        );
                    })}
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="w-8 h-8 rounded-full border-2 border-dashed border-slate-300 text-slate-400 hover:text-indigo-500 hover:border-indigo-400 flex items-center justify-center shrink-0 transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
};
export default DiyToolbar;