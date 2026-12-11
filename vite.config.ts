import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5173 },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 800, // three.js alone is ~520 kB minified
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
});
