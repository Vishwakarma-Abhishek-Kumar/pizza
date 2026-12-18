import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves this repo at /pizza/; the dev server stays at / (`vite preview` serves the build, so it uses the build's base)
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/pizza/' : '/',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1200,
  },
}))
