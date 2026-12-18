import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:4000",
      "/report": "http://127.0.0.1:4000",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/config/vitest.setup.js",
    pool: "threads",
    maxWorkers: 1,
  },
})
