import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/sources': 'http://localhost:8000',
      '/compounds': 'http://localhost:8000',
      '/assertions': 'http://localhost:8000',
      '/auth': 'http://localhost:8000',
      '/strains': {
        target: 'http://localhost:8000',
        bypass: req => req.headers.accept?.includes('text/html') ? '/index.html' : undefined,
      },
      '/seeds': 'http://localhost:8000',
      '/grows': 'http://localhost:8000',
      '/search': 'http://localhost:8000',
      '/health': 'http://localhost:8000',
    },
  },
})
