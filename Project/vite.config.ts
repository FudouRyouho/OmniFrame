import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@lib':       '/src/lib',
      '@domains':  '/src/domains',
      '@shared':    '/src/shared',
      '@core':      '/src/core',
      '@assets':    '/src/assets',
      '@providers': '/src/providers',
    },
  },
  test: {
    // Ningún test usa el DOM, y levantar jsdom por archivo triplicaba la duración de la suite. Un test
    // de componentes lo pide con `// @vitest-environment jsdom`.
    environment: 'node',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    exclude: [
      '**/node_modules/**',
      '**/__tests__-legacy/**',
      '**/dev/**',
    ],
  },
})
