import { useState, useCallback, useEffect } from 'react';

export const useDiyBoard = () => {
    const [boardSize, setBoardSize] = useState({ w: 52, h: 52 });
    const [grid, setGrid] = useState([]);
    
    // === 🚀 核心改造：Diff 差异化撤销系统 ===
    // history 不再存储整个 grid 数组，而是存储每次操作的 "变化点 (diff)"
    // 结构: [ [], [{x, y, prev, next}, ...], ... ]
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    
    const [traceImage, setTraceImage] = useState(null);
    const [traceOpacity, setTraceOpacity] = useState(0.4);
    const [isSymmetry, setIsSymmetry] = useState(false);

    const initGrid = useCallback((width, height, initialGrid = null) => {
        setBoardSize({ w: width, h: height });
        if (initialGrid) {
            setGrid(initialGrid); 
            setHistory([ [] ]); // 0 索引始终作为 Base (初始) 状态
            setHistoryIndex(0);
        } else {
            const emptyGrid = Array(height).fill(null).map(() => Array(width).fill(null));
            setGrid(emptyGrid); 
            setHistory([ [] ]); 
            setHistoryIndex(0);
        }
    }, []);

    const pushHistory = useCallback((newGrid) => {
        // 1. 智能提取差异 (Diff)
        const diff = [];
        for (let y = 0; y < boardSize.h; y++) {
            // 如果某一行在内存中是同一个引用，说明这一行完全没动过，直接跳过提速
            if (grid[y] === newGrid[y]) continue; 
            
            for (let x = 0; x < boardSize.w; x++) {
                const oldCell = grid[y]?.[x];
                const newCell = newGrid[y]?.[x];
                if (oldCell?.id !== newCell?.id) {
                    diff.push({ x, y, prev: oldCell, next: newCell });
                }
            }
        }

        // 如果没有任何实质性改变，不记录历史，防止无效撤销
        if (diff.length === 0) return;

        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(diff);
            // 限制最多 30 步历史记录 (30 个 diff + 1 个 base = 31)
            if (newHistory.length > 31) newHistory.shift(); 
            return newHistory;
        });
        
        setHistoryIndex(prev => Math.min(prev + 1, 30));
    }, [grid, boardSize.h, boardSize.w, historyIndex]);

    const undo = useCallback(() => {
        if (historyIndex > 0) {
            const diffToUndo = history[historyIndex];
            setGrid(prevGrid => {
                const newGrid = [...prevGrid]; // 仅拷贝最外层行指针
                diffToUndo.forEach(change => {
                    // 按需拷贝被修改的行，极限降低内存占用
                    if (newGrid[change.y] === prevGrid[change.y]) {
                        newGrid[change.y] = [...prevGrid[change.y]];
                    }
                    newGrid[change.y][change.x] = change.prev;
                });
                return newGrid;
            });
            setHistoryIndex(prev => prev - 1);
        }
    }, [history, historyIndex]);

    const redo = useCallback(() => {
        if (historyIndex < history.length - 1) {
            const nextIndex = historyIndex + 1;
            const diffToRedo = history[nextIndex];
            setGrid(prevGrid => {
                const newGrid = [...prevGrid];
                diffToRedo.forEach(change => {
                    if (newGrid[change.y] === prevGrid[change.y]) {
                        newGrid[change.y] = [...prevGrid[change.y]];
                    }
                    newGrid[change.y][change.x] = change.next;
                });
                return newGrid;
            });
            setHistoryIndex(nextIndex);
        }
    }, [history, historyIndex]);

    // === 🚀 填充算法内存优化 ===
    const fillArea = useCallback((startX, startY, targetColorObj) => {
        if (!grid || grid.length === 0) return;
        const h = grid.length; const w = grid[0].length;
        if (startX < 0 || startX >= w || startY < 0 || startY >= h) return;
        const targetId = targetColorObj ? targetColorObj.id : null;
        const originColor = grid[startY][startX];
        const originId = originColor ? originColor.id : null;
        if (originId === targetId) return; 

        const newGrid = [...grid]; // 按需拷贝优化，摒弃 map 深拷贝
        const queue = [[startX, startY]];
        let head = 0; 
        const visited = new Uint8Array(w * h);
        visited[startY * w + startX] = 1;

        while (head < queue.length) {
            const [cx, cy] = queue[head++];
            
            // 只克隆被涂色的那一行
            if (newGrid[cy] === grid[cy]) newGrid[cy] = [...grid[cy]];
            newGrid[cy][cx] = targetColorObj;
            
            const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
            for (let [dx, dy] of dirs) {
                const nx = cx + dx; const ny = cy + dy;
                if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    if (!visited[ny * w + nx]) {
                        // 使用原 grid 对比，保证准确性
                        const neighborColor = grid[ny][nx];
                        const neighborId = neighborColor ? neighborColor.id : null;
                        if (neighborId === originId) {
                            visited[ny * w + nx] = 1; queue.push([nx, ny]);
                        }
                    }
                }
            }
        }
        setGrid(newGrid); pushHistory(newGrid);
    }, [grid, pushHistory]);

    const [zoomResetTrigger, setZoomResetTrigger] = useState(0);
    const triggerZoomReset = useCallback(() => setZoomResetTrigger(prev => prev + 1), []);

    // === 🚀 描边算法内存优化 ===
    const applyStroke = useCallback((targetColorObj) => {
        if (!grid || grid.length === 0 || !targetColorObj) return;
        const h = grid.length; const w = grid[0].length;
        let hasChanges = false;
        const newGrid = [...grid]; // 按需拷贝优化

        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (grid[y][x] === null) {
                    let hasColoredNeighbor = false;
                    for (let dy = -1; dy <= 1; dy++) {
                        for (let dx = -1; dx <= 1; dx++) {
                            if (dx === 0 && dy === 0) continue;
                            const ny = y + dy, nx = x + dx;
                            if (ny >= 0 && ny < h && nx >= 0 && nx < w) {
                                if (grid[ny][nx] !== null) {
                                    hasColoredNeighbor = true;
                                    break;
                                }
                            }
                        }
                        if (hasColoredNeighbor) break;
                    }
                    if (hasColoredNeighbor) {
                        // 只克隆边缘被描边的那一行
                        if (newGrid[y] === grid[y]) newGrid[y] = [...grid[y]];
                        newGrid[y][x] = targetColorObj;
                        hasChanges = true;
                    }
                }
            }
        }
        if (hasChanges) {
            setGrid(newGrid); pushHistory(newGrid);
        }
    }, [grid, pushHistory]);

    const toggleMirror = useCallback(() => {
        if (!grid || grid.length === 0) return;
        const newGrid = grid.map(row => [...row].reverse());
        setGrid(newGrid);
        pushHistory(newGrid);
    }, [grid, pushHistory]);

    const saveDraft = useCallback(() => {
        if (grid && grid.length > 0) {
            const draftData = { w: boardSize.w, h: boardSize.h, grid, timestamp: Date.now() };
            localStorage.setItem('perler-diy-draft', JSON.stringify(draftData));
        }
    }, [grid, boardSize]);

    const clearDraft = useCallback(() => { localStorage.removeItem('perler-diy-draft'); }, []);

    return {
        boardSize, grid, setGrid, initGrid,
        history, historyIndex, pushHistory, undo, redo, fillArea,
        traceImage, setTraceImage, traceOpacity, setTraceOpacity,
        isSymmetry, setIsSymmetry, 
        toggleMirror,
        applyStroke,
        zoomResetTrigger, triggerZoomReset,
        saveDraft, clearDraft
    };
};