// 🚀 使用 Vite 规范读取环境变量
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'YOUR_SUPABASE_PROJECT_URL';
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY';

// AI 模型密钥
export const AI_CONFIG = {
  zhipu: import.meta.env.VITE_ZHIPU_API_KEY || '',
  qwen: import.meta.env.VITE_QWEN_API_KEY || ''
};

export const MAX_IMAGE_SIZE = 800;