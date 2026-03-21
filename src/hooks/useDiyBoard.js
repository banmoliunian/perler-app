import { useState, useCallback, useEffect } from 'react';

export const useDiyBoard = () => {
    const [boardSize, setBoardSize] = useState({ w: 52, h: 52 });
    const [grid, setGrid] = useState([]);
    
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    
    const [traceImage, setTraceImage] = useState(null);
    const [traceOpacity, setTraceOpacity] = useState(0.4);

    // === 新增：对称画笔状态 ===
    const [isSymmetry, setIsSymmetry] = useState(false);

    const initGrid = useCallback((width, height, initialGrid = null) => {
        setBoardSize({ w: width, h: height });
        if (initialGrid) {
            setGrid(initialGrid);
            setHistory([initialGrid]);
            setHistoryIndex(0);
        } else {
            const emptyGrid = Array(height).fill(null).map(() => Array(width).fill(null));
            setGrid(emptyGrid);
            setHistory([emptyGrid]);
            setHistoryIndex(0);
        }
    }, []);

    const pushHistory = useCallback((newGrid) => {
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(newGrid);
            if (newHistory.length > 30) newHistory.shift(); 
            return newHistory;
        });
        setHistoryIndex(prev => Math.min(prev + 1, 29));
    }, [historyIndex]);

    const undo = useCallback(() => {
        if (historyIndex > 0) {
            setHistoryIndex(prev => prev - 1);
            setGrid(history[historyIndex - 1].map(row => [...row]));
        }
    }, [history, historyIndex]);

    const redo = useCallback(() => {
        if (historyIndex < history.length - 1) {
            setHistoryIndex(prev => prev + 1);
            setGrid(history[historyIndex + 1].map(row => [...row]));
        }
    }, [history, historyIndex]);

    const fillArea = useCallback((startX, startY, targetColorObj) => {
        if (!grid || grid.length === 0) return;
        const h = grid.length;
        const w = grid[0].length;
        if (startX < 0 || startX >= w || startY < 0 || startY >= h) return;

        const targetId = targetColorObj ? targetColorObj.id : null;
        const originColor = grid[startY][startX];
        const originId = originColor ? originColor.id : null;

        if (originId === targetId) return; 

        const newGrid = grid.map(row => [...row]);
        const queue = [[startX, startY]];
        let head = 0; 
        
        const visited = new Uint8Array(w * h);
        visited[startY * w + startX] = 1;

        while (head < queue.length) {
            const [cx, cy] = queue[head++];
            newGrid[cy][cx] = targetColorObj;

            const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
            for (let [dx, dy] of dirs) {
                const nx = cx + dx;
                const ny = cy + dy;
                if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    if (!visited[ny * w + nx]) {
                        const neighborColor = newGrid[ny][nx];
                        const neighborId = neighborColor ? neighborColor.id : null;
                        if (neighborId === originId) {
                            visited[ny * w + nx] = 1;
                            queue.push([nx, ny]);
                        }
                    }
                }
            }
        }
        setGrid(newGrid);
        pushHistory(newGrid);
    }, [grid, pushHistory]);

    // 手动草稿暂存（替换掉自动存，防止卡顿和乱存）
    const saveDraft = useCallback(() => {
        if (grid && grid.length > 0) {
            const draftData = { w: boardSize.w, h: boardSize.h, grid, timestamp: Date.now() };
            localStorage.setItem('perler-diy-draft', JSON.stringify(draftData));
        }
    }, [grid, boardSize]);

    const clearDraft = useCallback(() => {
        localStorage.removeItem('perler-diy-draft');
    }, []);

    return {
        boardSize,
        grid, setGrid, initGrid,
        history, historyIndex, pushHistory, undo, redo,
        fillArea,
        traceImage, setTraceImage, traceOpacity, setTraceOpacity,
        isSymmetry, setIsSymmetry, // 导出对称状态
        saveDraft, clearDraft
    };
};