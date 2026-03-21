import React from 'react';
import { AlertCircle } from 'lucide-react';

const ConfirmDialog = ({ isOpen, message, onConfirm, onCancel, confirmText = '确定执行', cancelText = '取消', customButtons }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[2000] bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-200">
        <h3 className="text-lg font-bold text-slate-900 mb-3 flex items-center">
          <AlertCircle className="w-5 h-5 mr-2 text-indigo-600" />
          请确认操作
        </h3>
        <p className="text-slate-600 text-sm mb-6 whitespace-pre-wrap leading-relaxed">{message}</p>
        {/* 支持动态渲染多个按钮 */}
        <div className="flex justify-end gap-2 flex-wrap">
          {customButtons ? (
            customButtons.map((btn, index) => (
              <button key={index} onClick={btn.onClick} className={btn.className}>
                {btn.text}
              </button>
            ))
          ) : (
            <>
              <button onClick={onCancel} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-sm font-medium transition-colors">
                {cancelText}
              </button>
              <button onClick={onConfirm} className="px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-sm font-bold transition-colors shadow-md shadow-indigo-200">
                {confirmText}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;