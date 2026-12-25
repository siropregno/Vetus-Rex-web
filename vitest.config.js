import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // El mismo JSX que el build: sin esto, los componentes que no importan React fallan en los tests.
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{js,jsx}', 'supabase/**/*.test.js'],
  },
})
