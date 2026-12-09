import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base 使用相对路径，构建产物可以直接放在任意目录或子路径下托管。
// 入口有两个：index.html（使用说明）与 autoview.html（文件预览，对外的固定调用方式）。
export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        index: 'index.html',
        autoview: 'autoview.html'
      }
    }
  },
  server: {
    port: 5173,
    host: true
  }
})
