import { useState, useRef, useCallback } from 'react';

export const useCanvasZoom = (canvasPhysicalSize) => {
  const [zoomValue, setZoomValue] = useState('fit'); 
  const [isPinching, setIsPinching] = useState(false);

  // 用于记录双指缩放初始状态的内部 Refs
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(null);
  const wheelTimeoutRef = useRef(null);

  // === 新增：用于记录缩放中心点和初始滚动条位置的 Refs ===
  const pinchCenterRef = useRef({ x: 0, y: 0 });
  const scrollStartRef = useRef({ left: 0, top: 0 });

  // 放大按钮逻辑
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

  // 缩小按钮逻辑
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

  // 核心：绑定原生 DOM 手势事件
  const attachZoomGestures = useCallback((container, canvasElemRef) => {
    if (!container) return;

    const handleTouchStart = (e) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        setIsPinching(true);
        
        const t1 = e.touches[0];
        const t2 = e.touches[1];

        // 计算初始双指距离
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        pinchStartDistRef.current = dist;

        // === 新增：计算双指中心点 (相对于视口) ===
        pinchCenterRef.current = {
          x: (t1.clientX + t2.clientX) / 2,
          y: (t1.clientY + t2.clientY) / 2
        };

        // === 新增：记录当前的滚动条状态 ===
        scrollStartRef.current = {
          left: container.scrollLeft,
          top: container.scrollTop
        };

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
        
        const t1 = e.touches[0];
        const t2 = e.touches[1];

        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        const scale = dist / pinchStartDistRef.current;
        let newZoom = pinchStartZoomRef.current * scale;
        newZoom = Math.max(0.1, Math.min(newZoom, 10)); // 限制范围
        
        setZoomValue(newZoom);

        // === 核心算法：以双指中心进行滚动条反向补偿 ===
        if (pinchStartZoomRef.current > 0) {
          const zoomRatio = newZoom / pinchStartZoomRef.current;
          const rect = container.getBoundingClientRect();
          
          // 计算中心点相对于容器边缘的距离
          const cx = pinchCenterRef.current.x - rect.left;
          const cy = pinchCenterRef.current.y - rect.top;

          // 使用 setTimeout 确保在 React 渲染新尺寸后再滚动，避免被边界截断
          setTimeout(() => {
            container.scrollLeft = (scrollStartRef.current.left + cx) * zoomRatio - cx;
            container.scrollTop = (scrollStartRef.current.top + cy) * zoomRatio - cy;
          }, 0);
        }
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
        
        const rect = container.getBoundingClientRect();
        // === 以当前鼠标指针位置作为缩放中心点 ===
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const startScrollLeft = container.scrollLeft;
        const startScrollTop = container.scrollTop;

        const zoomDelta = e.deltaY * -0.005;
        
        setZoomValue(prev => {
          let current = prev === 'fit' ? (canvasElemRef.current ? canvasElemRef.current.clientWidth / canvasPhysicalSize.w : 1) : prev;
          const newZoom = Math.max(0.1, Math.min(current + zoomDelta, 10));
          
          // === 同步补偿鼠标滚轮的缩放偏移 ===
          const zoomRatio = newZoom / current;
          setTimeout(() => {
            container.scrollLeft = (startScrollLeft + cx) * zoomRatio - cx;
            container.scrollTop = (startScrollTop + cy) * zoomRatio - cy;
          }, 0);

          return newZoom;
        });

        clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = setTimeout(() => setIsPinching(false), 200);
      }
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);
    container.addEventListener('wheel', handleWheel, { passive: false });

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