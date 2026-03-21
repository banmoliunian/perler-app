import { useState, useRef, useCallback } from 'react';

export const useCanvasZoom = (canvasPhysicalSize) => {
  const [zoomValue, setZoomValue] = useState('fit'); // 'fit' 或具体的数值比例
  const [isPinching, setIsPinching] = useState(false);

  // 用于记录双指缩放初始状态的内部 Refs
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(null);
  const wheelTimeoutRef = useRef(null);

  // 放大按钮逻辑 [cite: 248, 249, 250]
  const handleZoomIn = useCallback((activeCanvasRef) => {
    if (zoomValue === 'fit') {
      if (!activeCanvasRef.current || canvasPhysicalSize.w === 0) return;
      const renderedWidth = activeCanvasRef.current.clientWidth;
      const currentScale = renderedWidth / canvasPhysicalSize.w;
      setZoomValue(currentScale + 0.2);
    } else {
      setZoomValue(prev => Math.min(10, prev + 0.2));
    }
  }, [zoomValue, canvasPhysicalSize.w]);

  // 缩小按钮逻辑 [cite: 251, 252, 253]
  const handleZoomOut = useCallback((activeCanvasRef) => {
    if (zoomValue === 'fit') {
      if (!activeCanvasRef.current || canvasPhysicalSize.w === 0) return;
      const renderedWidth = activeCanvasRef.current.clientWidth;
      const currentScale = renderedWidth / canvasPhysicalSize.w;
      setZoomValue(Math.max(0.1, currentScale - 0.2));
    } else {
      setZoomValue(prev => Math.max(0.1, prev - 0.2));
    }
  }, [zoomValue, canvasPhysicalSize.w]);

  // 核心：绑定原生 DOM 手势事件 [cite: 95, 96, 110, 111]
  const attachZoomGestures = useCallback((container, canvasElemRef) => {
    if (!container) return;

    const handleTouchStart = (e) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        setIsPinching(true);
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartDistRef.current = dist;

        setZoomValue(prev => {
          let current = prev;
          if (current === 'fit') {
            if (canvasElemRef.current && canvasPhysicalSize.w) {
              current = canvasElemRef.current.clientWidth / canvasPhysicalSize.w;
            } else {
              current = 1;
            }
          }
          pinchStartZoomRef.current = current;
          return current;
        });
      }
    };

    const handleTouchMove = (e) => {
      if (e.touches.length === 2 && pinchStartDistRef.current) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const scale = dist / pinchStartDistRef.current;
        let newZoom = pinchStartZoomRef.current * scale;
        newZoom = Math.max(0.1, Math.min(newZoom, 10)); // 限制缩放范围在 0.1x 到 10x
        setZoomValue(newZoom);
      }
    };

    const handleTouchEnd = (e) => {
      if (e.touches.length < 2) {
        pinchStartDistRef.current = null;
        setIsPinching(false);
      }
    };

    const handleWheel = (e) => {
      // 捕获 Ctrl + 滚轮 或 触控板双指上下滑动
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setIsPinching(true);
        const zoomDelta = e.deltaY * -0.005;
        setZoomValue(prev => {
          let current = prev === 'fit' ? (canvasElemRef.current ? canvasElemRef.current.clientWidth / canvasPhysicalSize.w : 1) : prev;
          return Math.max(0.1, Math.min(current + zoomDelta, 10));
        });

        // 延迟恢复 isPinching 状态以确保平滑动画 [cite: 107, 108]
        clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = setTimeout(() => setIsPinching(false), 200);
      }
    };

    // 绑定事件，注意 passive: false 是为了允许 e.preventDefault() 阻止页面默认滚动 [cite: 109, 110]
    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);
    container.addEventListener('wheel', handleWheel, { passive: false });

    // 返回清理函数 [cite: 111]
    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      container.removeEventListener('wheel', handleWheel);
      clearTimeout(wheelTimeoutRef.current);
    };
  }, [canvasPhysicalSize.w]);

  return {
    zoomValue,
    setZoomValue,
    isPinching,
    handleZoomIn,
    handleZoomOut,
    attachZoomGestures
  };
};