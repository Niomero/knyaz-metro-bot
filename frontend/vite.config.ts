import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    // Keep the build compatible with Vite 8's Rolldown-based bundler.
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:10000', changeOrigin: true },
    },
  },
})
