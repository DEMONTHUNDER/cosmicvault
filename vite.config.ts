import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'assets',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/prism-entry.tsx',
      output: {
        entryFileNames: 'prism-stage.js',
        chunkFileNames: 'prism-[name].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith('.css')) {
            return 'prism-stage.css';
          }
          return 'prism-[name][extname]';
        },
      },
    },
  },
});
