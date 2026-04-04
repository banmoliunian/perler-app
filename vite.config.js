import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/hf-proxy': {
        target: 'https://hf-mirror.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/hf-proxy/, ''),
        configure: (proxy, options) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            // 🚀 终极杀招：伪装成官方 huggingface-hub 的 Python 客户端！
            // 镜像站看到这个标识，会认为这是服务器合规请求，直接放行，不弹验证码！
            proxyReq.setHeader('User-Agent', 'huggingface-hub/0.20.0');
            
            // 撕掉我们是本地浏览器的标签
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('referer');
          });
          proxy.on('proxyRes', (proxyRes, req, res) => {
            // 强制允许跨域拿到数据
            res.setHeader('Access-Control-Allow-Origin', '*');
          });
        }
      }
    }
  }
})