import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages (project site, যেমন duare-meherpur.github.io/Duare/) +
// user site দুটোতেই চলে — relative path ব্যবহার করা হয়েছে।
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 600,
  },
})
