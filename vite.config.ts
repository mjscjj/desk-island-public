import { defineConfig } from "vite";
// base 用相对路径，桌面壳用 file:// 打开 dist 也能找到资源；开发时 /api 转给本机的 AI 小服务
export default defineConfig({ base: "./", server: { proxy: { "/api": "http://127.0.0.1:5300" } }, preview: { proxy: { "/api": "http://127.0.0.1:5300" } } });
