import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@secondeye/types': path.resolve(__dirname, '../../packages/types/src'),
      '@secondeye/utils': path.resolve(__dirname, '../../packages/utils/src'),
      '@secondeye/validation': path.resolve(__dirname, '../../packages/validation/src'),
      '@secondeye/config': path.resolve(__dirname, '../../packages/config/src'),
    },
  },
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
