import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

// Two build targets:
//   default   -> dist/ : regular web app, talks to the Node.js server (Socket.io)
//   artifact  -> dist-artifact/ : one IIFE bundle for a claude.ai artifact page,
//                online play through the artifact `room` capability, no server.
export default defineConfig(({ mode }) => {
  const artifact = mode === 'artifact';
  return {
    plugins: [react()],
    resolve: { alias: { '@shared': path.resolve(here, '../shared') } },
    define: {
      __ARTIFACT__: JSON.stringify(artifact),
      ...(artifact ? { 'process.env.NODE_ENV': '"production"' } : {}),
    },
    server: {
      port: 5173,
      host: true, // reachable from a phone on the same Wi-Fi
      proxy: {
        '/socket.io': { target: 'http://localhost:3001', ws: true },
        '/api': { target: 'http://localhost:3001' },
      },
    },
    build: artifact
      ? {
          outDir: 'dist-artifact',
          emptyOutDir: true,
          cssCodeSplit: false,
          lib: {
            entry: path.resolve(here, 'src/main.jsx'),
            formats: ['iife'],
            name: 'PixelArena',
            fileName: () => 'game.js',
          },
          rollupOptions: { output: { inlineDynamicImports: true, assetFileNames: 'game.[ext]' } },
        }
      : { outDir: 'dist', emptyOutDir: true },
  };
});
