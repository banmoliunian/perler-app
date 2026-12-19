# 半墨の工作台（拼豆工具集）

React + Vite 单页应用，七个模块：图纸生成、DIY 自由画板、图纸广场、创作日记、云端库存、接单算料、沉浸拼豆助手。

## DIY 画板说明

`public/diy/index.html` 是一份**独立的单文件画板**（原生 Canvas 实现，无 React 依赖，可以直接双击打开）：
五层离屏合成、差分开销式撤销、选区抠图拖动、图纸反向导入、三套主题、施工海报与透明纯享图导出。

`src/features/DiyBoard/DiyTab.jsx` 用 iframe 内嵌该页面，父子只通过 `postMessage` 通信：

| 方向 | 消息 | 用途 |
| --- | --- | --- |
| 子 → 父 | `diy:ready` | 画板加载完成 |
| 子 → 父 | `diy:step` `{step}` | `drawing` 时收起底部导航，`setup` 时恢复 |
| 子 → 父 | `diy:publish` | 用户点了画板顶栏的「发布」 |
| 父 → 子 | `diy:request-grid` | 向画板要完整网格 |
| 子 → 父 | `diy:grid` `{boardSize, grid}` | 发布用 |

「发布到图纸广场」由 React 侧接管（复用 `DiyPublishModal` + `utils/diyExport` + Supabase）。
`?embed=1` 会让画板进入嵌入模式：顶栏多一个发布按钮，并自动存草稿（切 Tab 卸载 iframe 也不丢画布）。

## 环境变量

| 变量 | 用途 | 生效范围 |
| --- | --- | --- |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | 连接 Supabase（库存、订单、图纸广场、日记） | 前端，会被打进 bundle |
| `DEEPSEEK_API_KEY` | 图纸图例识别（`api/analyze-image.js`） | 仅服务端，**不要**加 `VITE_` 前缀 |

- 部署：在 Vercel 项目设置里配同名环境变量即可。
- 本地：`vite dev` 只跑前端，不跑 `api/`；要联调识别接口用 `vercel dev`（会读本地 `.env`）。

## 开发

```bash
npm install
npm run dev      # 开发
npm run build    # 构建到 dist/
```

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
