import React, { useMemo } from 'react';
import { Hand, Pencil, Eraser, PaintBucket, Undo, Redo, Plus, Palette } from 'lucide-react';
import { MARD_PALETTE } from '../../constants/colors';

const DiyToolbar = ({ 
    diyHook, 
    activeTool, 
    setActiveTool, 
    activeColorId, 
    setActiveColorId, 
    openColorPicker 
}) => {
    const { grid, history, historyIndex, undo, redo } = diyHook;

    // === 1. 动态提取画布上已使用的颜色 ===
    const usedColorIds = useMemo(() => {
        if (!grid || grid.length === 0) return [];
        const ids = new Set();
        grid.forEach(row => {
            row.forEach(cell => {
                if (cell && cell.id) ids.add(cell.id);
            });
        });
        // 保证当前选中的颜色也一定在快捷列表中
        if (activeColorId) ids.add(activeColorId);
        return Array.from(ids);
    }, [grid, activeColorId]);

    // === 2. 状态推导 ===
    const canUndo = historyIndex > 0;
    const canRedo = historyIndex < history.length - 1;
    const activeColorObj = MARD_PALETTE.find(c => c.id === activeColorId);

    // === 3. 辅助渲染函数 ===
    const ToolButton = ({ id, icon: Icon, title }) => {
        const isActive = activeTool === id;
        return (
            <button 
                onClick={() => setActiveTool(id)}
                className={`p-3 rounded-xl transition-all flex items-center justify-center group relative ${isActive ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:bg-slate-100 hover:text-indigo-600'}`}
                title={title}
            >
                <Icon className="w-5 h-5 md:w-6 md:h-6" />
                {/* 悬浮提示框 (仅在桌面端有效) */}
                <span className="absolute left-full ml-3 px-2 py-1 bg-slate-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 transition-opacity hidden md:block">
                    {title}
                </span>
            </button>
        );
    };

    return (
        <div className="w-16 md:w-20 bg-white border-r border-slate-200 shadow-[2px_0_10px_rgba(0,0,0,0.02)] flex flex-col items-center py-4 z-20 shrink-0 h-full overflow-y-auto scrollbar-none">
            
            {/* --- 基础工具区 --- */}
            <div className="flex flex-col gap-2 w-full px-2">
                <ToolButton id="move" icon={Hand} title="拖拽画布 (双指可缩放)" />
                <ToolButton id="pen" icon={Pencil} title="画笔 (点击或拖拽绘制)" />
                <ToolButton id="fill" icon={PaintBucket} title="油漆桶 (连续区域填色)" />
                <ToolButton id="eraser" icon={Eraser} title="橡皮擦" />
            </div>

            <div className="w-8 h-px bg-slate-200 my-4 shrink-0"></div>

            {/* --- 撤销/重做区 --- */}
            <div className="flex flex-col gap-2 w-full px-2">
                <button 
                    onClick={undo} 
                    disabled={!canUndo}
                    className={`p-3 rounded-xl flex items-center justify-center transition-colors ${canUndo ? 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600' : 'text-slate-300 cursor-not-allowed'}`}
                    title="撤销 (Undo)"
                >
                    <Undo className="w-5 h-5 md:w-6 md:h-6" />
                </button>
                <button 
                    onClick={redo} 
                    disabled={!canRedo}
                    className={`p-3 rounded-xl flex items-center justify-center transition-colors ${canRedo ? 'text-slate-500 hover:bg-slate-100 hover:text-indigo-600' : 'text-slate-300 cursor-not-allowed'}`}
                    title="重做 (Redo)"
                >
                    <Redo className="w-5 h-5 md:w-6 md:h-6" />
                </button>
            </div>

            <div className="w-8 h-px bg-slate-200 my-4 shrink-0"></div>

            {/* --- 动态颜色面板 --- */}
            <div className="flex flex-col items-center gap-3 w-full px-1">
                <span className="text-[10px] text-slate-400 font-bold tracking-widest uppercase">Color</span>
                
                {/* 当前活动颜色 (大圆) */}
                <button 
                    onClick={() => {
                        openColorPicker('paint', (id) => {
                            setActiveColorId(id);
                            if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen');
                        });
                    }}
                    className="relative w-10 h-10 md:w-12 md:h-12 rounded-full border-[3px] shadow-inner flex items-center justify-center hover:scale-105 transition-transform shrink-0"
                    style={{ 
                        backgroundColor: activeColorObj ? `rgb(${activeColorObj.rgb.join(',')})` : '#cbd5e1',
                        borderColor: (activeTool === 'pen' || activeTool === 'fill') ? '#4f46e5' : '#e2e8f0'
                    }}
                    title="点击更换全局画笔颜色"
                >
                    {activeColorObj ? (
                        <span className="text-[10px] md:text-xs font-black mix-blend-difference text-white/90 drop-shadow-md">
                            {activeColorId}
                        </span>
                    ) : (
                        <Palette className="w-4 h-4 text-slate-400" />
                    )}
                </button>

                {/* 快捷取色区 (动态小圆点) */}
                <div className="flex flex-col items-center gap-2 mt-2 w-full overflow-y-auto scrollbar-none pb-4">
                    {usedColorIds.map(id => {
                        const colorObj = MARD_PALETTE.find(c => c.id === id);
                        if (!colorObj) return null;
                        const isSelected = id === activeColorId;
                        return (
                            <button
                                key={id}
                                onClick={() => {
                                    setActiveColorId(id);
                                    if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen');
                                }}
                                className={`w-6 h-6 md:w-8 md:h-8 rounded-full border-2 shadow-sm transition-all shrink-0 flex items-center justify-center ${isSelected ? 'border-indigo-500 scale-110' : 'border-slate-200 hover:scale-105 hover:border-indigo-300'}`}
                                style={{ backgroundColor: `rgb(${colorObj.rgb.join(',')})` }}
                                title={`吸取色号: ${id}`}
                            >
                                {/* 极小字号显示色号ID，防止颜色相近无法区分 */}
                                {isSelected && <span className="text-[8px] font-black mix-blend-difference text-white/80">{id}</span>}
                            </button>
                        );
                    })}

                    {/* 唤起全局调色板的快捷按钮 */}
                    <button 
                        onClick={() => {
                            openColorPicker('paint', (id) => {
                                setActiveColorId(id);
                                if (activeTool === 'move' || activeTool === 'eraser') setActiveTool('pen');
                            });
                        }}
                        className="w-6 h-6 md:w-8 md:h-8 rounded-full border-2 border-dashed border-slate-300 text-slate-400 hover:text-indigo-500 hover:border-indigo-400 flex items-center justify-center shrink-0 transition-colors mt-1"
                        title="从色卡库中添加新颜色"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>
            </div>

        </div>
    );
};

export default DiyToolbar;