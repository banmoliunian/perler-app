import React from 'react';
import { AlertCircle } from 'lucide-react';

const Toast = ({ message }) => {
  if (!message) return null;

  return (
    <div className="fixed top-4 md:top-6 left-1/2 transform -translate-x-1/2 z-[3000] w-[90%] md:w-auto text-center bg-slate-800 text-white px-4 py-2 md:px-6 md:py-3 rounded-full shadow-2xl font-medium animate-in slide-in-from-top-10 fade-in duration-300 flex items-center justify-center text-sm md:text-base border border-slate-700">
      <AlertCircle className="w-4 h-4 md:w-5 md:h-5 mr-2 text-indigo-400 shrink-0" />
      <span>{message}</span>
    </div>
  );
};

export default Toast;