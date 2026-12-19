import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 固定到配置文件所在的真实目录：在 Tauri 的 ASCII junction 下构建时，
// Node 可能把 cwd 与 config import.meta.url 解析成不同路径，显式 root 可避免
// Rollup 生成非法的相对输出名（例如 "../../任务封面制作器/.../index.html"）。
const root = resolve(fileURLToPath(new URL('.', import.meta.url)))
const host = process.env.TAURI_DEV_HOST

// https://vite.dev/config/
export default defineConfig({
  root,
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(root, 'src'),
      '@shared': resolve(root, 'src/shared')
    }
  },

  // Vite options tailored for Tauri development.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**']
    }
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: {
    outDir: resolve(root, 'dist'),
    // Windows is always WebView2 (Chromium), so we can target a modern browser baseline.
    target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
    minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG)
  }
})
