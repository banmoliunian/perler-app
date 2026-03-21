import {
    useState,
    useCallback,
    useEffect
} from 'react';

export const useDiyBoard = () => {
    // === 1. 基础画布与历史栈状态 ===
    const [boardSize, setBoardSize] = useState({
        w: 52,
        h: 52
    });
    const [grid, setGrid] = useState([]);

    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // === 2. 拓印底图状态 ===
    const [traceImage, setTraceImage] = useState(null);
    const [traceOpacity, setTraceOpacity] = useState(0.4);

    // === 3. 初始化画板 ===
    const initGrid = useCallback((width, height, initialGrid = null) => {
        setBoardSize({
            w: width,
            h: height
        });
        if (initialGrid) {
            setGrid(initialGrid);
            setHistory([initialGrid]);
            setHistoryIndex(0);
        } else {
            // 初始化完全透明(null)的二维数组
            const emptyGrid = Array(height).fill(null).map(() => Array(width).fill(null));
            setGrid(emptyGrid);
            setHistory([emptyGrid]);
            setHistoryIndex(0);
        }
    }, []);

    // === 4. 历史记录控制 (限定最大30步防内存溢出) ===
    const pushHistory = useCallback((newGrid) => {
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(newGrid);
            if (newHistory.length > 30) newHistory.shift(); // 超过30步删除最早的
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

    // === 5. 高性能油漆桶算法 (非递归 BFS 广度优先) ===
    const fillArea = useCallback((startX, startY, targetColorObj) => {
        if (!grid || grid.length === 0) return;
        const h = grid.length;
        const w = grid[0].length;
        if (startX < 0 || startX >= w || startY < 0 || startY >= h) return;

        const targetId = targetColorObj ? targetColorObj.id : null;
        const originColor = grid[startY][startX];
        const originId = originColor ? originColor.id : null;

        if (originId === targetId) return; // 颜色相同无需填充

        const newGrid = grid.map(row => [...row]);

        // 性能优化核心：使用双指针队列取代 shift()，极大幅度提升数组处理速度
        const queue = [
            [startX, startY]
        ];
        let head = 0;

        // 性能优化核心：用一维 TypedArray 记录已访问像素，比 Set() 快几十倍
        const visited = new Uint8Array(w * h);
        visited[startY * w + startX] = 1;

        while (head < queue.length) {
            const [cx, cy] = queue[head++];
            newGrid[cy][cx] = targetColorObj;

            // 搜索上下左右
            const dirs = [
                [0, -1],
                [0, 1],
                [-1, 0],
                [1, 0]
            ];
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

    // === 6. 手动草稿暂存机制 (仅在退出且用户选择保留时调用) ===
    const saveDraft = useCallback(() => {
        if (grid && grid.length > 0) {
            const draftData = {
                w: boardSize.w,
                h: boardSize.h,
                grid,
                timestamp: Date.now()
            };
            localStorage.setItem('perler-diy-draft', JSON.stringify(draftData));
        }
    }, [grid, boardSize]);

    const clearDraft = useCallback(() => {
        localStorage.removeItem('perler-diy-draft');
    }, []);

    return {
        boardSize,
        grid,
        setGrid,
        initGrid,
        history,
        historyIndex,
        pushHistory,
        undo,
        redo,
        fillArea,
        traceImage,
        setTraceImage,
        traceOpacity,
        setTraceOpacity,
        saveDraft,
        clearDraft 
    };
};