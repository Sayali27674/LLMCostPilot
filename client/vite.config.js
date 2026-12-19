import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4000",
        changeOrigin: false,
        timeout: 30000,
        proxyTimeout: 30000,
      },
      "/report": {
        target: "http://127.0.0.1:4000",
        changeOrigin: false,
        timeout: 30000,
        proxyTimeout: 30000,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/config/vitest.setup.js",
    pool: "threads",
    maxWorkers: 1,
  },
})
