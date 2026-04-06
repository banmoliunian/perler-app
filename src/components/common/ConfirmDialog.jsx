import React, { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

const ConfirmDialog = ({ isOpen, message, onConfirm, onCancel, confirmText = '确定执行', cancelText = '取消', customButtons }) => {
  // 🚀 新增：内部处理状态，用于锁定按钮防连点
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) {
    // 弹窗关闭时，重置状态，防止下次打开还是 loading
    if (isProcessing) setIsProcessing(false);
    return null;
  }

  // 🚀 核心拦截器：包装外部传入的确认函数
  const handleConfirm = async () => {
    if (isProcessing) return; // 如果正在处理中，直接拦截一切点击
    
    setIsProcessing(true); // 锁定按钮
    try {
      if (onConfirm) {
        // 等待外部的异步任务执行完毕 (比如数据库扣减)
        await onConfirm();
      }
    } catch (error) {
      console.error("确认操作执行异常:", error);
    } finally {
      // 如果弹窗没有被父组件注销，恢复按钮状态
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200">
        <h3 className="text-lg font-bold text-slate-900 mb-3 flex items-center">
          <AlertCircle className="w-5 h-5 mr-2 text-indigo-600" />
          请确认操作
        </h3>
        <p className="text-slate-600 text-sm mb-6 whitespace-pre-wrap leading-relaxed">{message}</p>
        
        <div className="flex justify-end gap-2 flex-wrap">
          {customButtons ? (
            customButtons.map((btn, index) => (
              <button 
                key={index} 
                onClick={async () => {
                  if (isProcessing) return;
                  setIsProcessing(true);
                  try { await btn.onClick(); } 
                  finally { setIsProcessing(false); }
                }} 
                disabled={isProcessing}
                className={`${btn.className} disabled:opacity-50 transition-opacity`}
              >
                {btn.text}
              </button>
            ))
          ) : (
            <>
              <button 
                onClick={onCancel} 
                disabled={isProcessing} 
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {cancelText}
              </button>
              
              {/* 🚀 按钮 UI 升级：加入 Loading 圈和文案切换 */}
              <button 
                onClick={handleConfirm} 
                disabled={isProcessing} 
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-sm font-bold transition-all shadow-md shadow-indigo-200 disabled:opacity-50 disabled:shadow-none flex items-center justify-center min-w-[100px]"
              >
                {isProcessing ? (
                  <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> 处理中</>
                ) : (
                  confirmText
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;