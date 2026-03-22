import React, { useMemo } from 'react';
// 🚀 核心修改：在 imports 中引入 Columns2 图标
import { Hand, Pencil, Eraser, PaintBucket, Plus, Palette, Minus, Wand2, Focus, Pipette, FlipHorizontal, Columns2 } from 'lucide-react';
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

    const ToolButton = ({ id, icon: Icon, title, label, isToggle = false, isActiveOverride, onClickOverride }) => {
        const isActive = isToggle ? isActiveOverride : activeTool === id;
        const handleClick = onClickOverride || (() => setActiveTool(id));
        return (
            <button 
                onClick={handleClick}
                className={`p-1.5 md:p-1.5 md:py-2 rounded-lg md:rounded-xl transition-all flex flex-col items-center justify-center shrink-0 min-w-[38px] md:w-full md:aspect-square ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600 bg-white border border-slate-100 md:border-transparent'}`}
                title={title}
            >
                <Icon className="w-4 h-4 md:w-5 md:h-5 mb-0.5 md:mb-1" />
                <span className="text-[8px] md:text-[10px] font-medium leading-none">{label}</span>
            </button>
        );
    };

    return (
        <div className="w-full md:w-32 bg-white border-t md:border-t-0 md:border-r border-slate-200 shadow-[0_-5px_15px_rgba(0,0,0,0.03)] flex flex-col z-20 shrink-0 md:h-full md:overflow-y-auto pb-safe">
            
            {/* === 第一行：基础绘画工具 + 当前主色 === */}
            <div className="flex flex-row md:flex-col justify-between md:justify-start items-center p-2 border-b border-slate-100 md:border-none w-full">
                
                {/* 左侧：画笔工具组 (flex-1 justify-center 使其居中) */}
                <div className="flex flex-row md:grid md:grid-cols-2 gap-1.5 md:gap-2 flex-1 justify-center md:justify-start">
                    <ToolButton id="move" icon={Hand} title="抓手 (平移画布)" label="抓手" />
                    <ToolButton id="picker" icon={Pipette} title="吸色 (吸取画布已有颜色)" label="吸色" />
                    <ToolButton id="pen" icon={Pencil} title="画笔 (绘制像素点)" label="画笔" />
                    <ToolButton id="line" icon={Minus} title="直线 (绘制两点间直线)" label="直线" />
                    <ToolButton id="fill" icon={PaintBucket} title="填充 (对连通区域上色)" label="填充" />
                    <ToolButton id="eraser" icon={Eraser} title="橡皮 (擦除像素点)" label="橡皮" />
                </div>

                {/* 恢复：竖向分割线 */}
                <div className="w-px h-6 md:w-full md:h-px bg-slate-200 mx-2 md:my-2 shrink-0"></div>

                {/* 右侧：当前激活的主颜色 */}
                <div className="flex justify-center shrink-0 md:w-full">
                    <button 
                        onClick={() => { openColorPicker('paint', (id) => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }); }}
                        className="relative w-10 h-10 md:w-16 md:h-16 rounded-full border-[2px] md:border-[3px] shadow-sm flex items-center justify-center hover:scale-105 transition-transform"
                        style={{ backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1', borderColor: (activeTool === 'pen' || activeTool === 'fill' || activeTool === 'line') ? '#4f46e5' : '#e2e8f0' }}
                    >
                        {activeColorObj ? <span className="text-[10px] md:text-sm font-black mix-blend-difference text-white/90 drop-shadow-md">{activeColorId}</span> : <Palette className="w-4 h-4 md:w-6 md:h-6 text-slate-400" />}
                    </button>
                </div>
            </div>

            {/* === 第二行：操作工具 + 历史色板 === */}
            <div className="flex flex-row md:flex-col justify-between md:justify-start items-center p-2 w-full bg-slate-50 md:bg-transparent flex-1">
                
                {/* 左侧：操作工具组 (flex-1 justify-center 使其居中) */}
                <div className="flex flex-row md:grid md:grid-cols-2 gap-1.5 md:gap-2 flex-1 justify-center md:justify-start">
                    {/* === 🚀 核心修复：对称按钮使用代表两个区域对称的 Columns2 图标，并更新 title 🚀 === */}
                    <ToolButton 
                        isToggle 
                        isActiveOverride={isSymmetry} 
                        onClickOverride={() => setIsSymmetry(!isSymmetry)} 
                        icon={Columns2} 
                        title="开启/关闭水平对称模式 (画一边对边自动生效)" 
                        label="对称" 
                    />
                    
                    {/* === 🚀 核心修复：镜像按钮保留代表水平翻转动作的 FlipHorizontal 图标，并更新 title 🚀 === */}
                    <ToolButton 
                        isToggle={false} 
                        isActiveOverride={false} 
                        onClickOverride={toggleMirror} 
                        icon={FlipHorizontal} 
                        title="一键将已有内容水平翻转 (支持撤销)" 
                        label="镜像" 
                    />
                    
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={() => applyStroke(activeColorObj)} icon={Wand2} title="为当前画面一键生成包围描边" label="描边" />
                    <ToolButton isToggle isActiveOverride={false} onClickOverride={triggerZoomReset} icon={Focus} title="复位画布视角" label="复位" />
                </div>

                {/* 恢复：竖向分割线 */}
                <div className="w-px h-6 md:w-full md:h-px bg-slate-200 mx-2 md:my-2 shrink-0"></div>

                {/* 右侧：历史记录颜色 (flex-1 对齐，保持分割线居中) */}
                <div className="flex flex-row md:grid md:grid-cols-2 gap-2 md:gap-3 flex-1 justify-start md:justify-center items-center place-items-center overflow-x-auto scrollbar-none pr-1 md:pr-0">
                    {usedColorIds.map(id => {
                        const colorObj = MARD_PALETTE.find(c => c.id === id);
                        if (!colorObj) return null;
                        const isSelected = id === activeColorId;
                        return (
                            <button
                                key={id}
                                onClick={() => { setActiveColorId(id); if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen'); }}
                                className={`w-7 h-7 md:w-full md:aspect-square rounded-full border-2 shadow-sm transition-all shrink-0 flex items-center justify-center ${isSelected ? 'border-indigo-500 scale-110' : 'border-slate-200 hover:scale-105 hover:border-indigo-300'}`}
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