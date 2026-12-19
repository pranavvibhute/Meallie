import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const { API_PROXY_TARGET } = loadEnv(mode, root, 'API_PROXY_TARGET');

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
      proxy: { '/api': API_PROXY_TARGET || 'http://localhost:3000' },
    },
  };
});
