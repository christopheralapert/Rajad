
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'node:url';

export default defineConfig(async ({ command }) => ({
  // Deployment note:
  // The site is hosted at https://sinu-domeen.ee/Rajad/
  // So for production builds we set Vite's base to "/Rajad/".
  // In dev we keep "/" so `npm run dev` works as usual.
  base: command === 'build' ? '/Rajad/' : '/',
  plugins: [react(), (await import('@tailwindcss/vite')).default()],
  resolve: {
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
  },
  server: {
    port: 3000,
    strictPort: false,
    open: true,
    proxy: {
      '/api': 'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
    },
  },
}));
