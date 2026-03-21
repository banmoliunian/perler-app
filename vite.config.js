import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate', // 发现新版本时自动更新
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: '半墨の拼豆工作台',
        short_name: '拼豆工作台',
        description: '私有云端数据同步 • 智能图像解析的拼豆艺术工作台',
        theme_color: '#4f46e5', // 对应你在 UI 中大量使用的 indigo-600
        background_color: '#f8fafc', // 对应底色 slate-50
        display: 'standalone', // 像原生应用一样独立全屏运行，隐藏浏览器地址栏
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable' // 适配 Android 的自适应图标
          }
        ]
      },
      workbox: {
        // 告诉 Service Worker 缓存哪些文件，实现离线可用
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // 忽略超大文件或不想被缓存的 API 路径
        maximumFileSizeToCacheInBytes: 4000000 
      }
    })
  ],
})