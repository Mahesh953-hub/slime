import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    target: 'es2018',
    minify: 'terser',
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three']
        }
      }
    }
  },
  server: { port: 3000 }
})
