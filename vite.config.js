import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  optimizeDeps: {
    include: ['latex.js', 'katex', 'jszip', 'idb', 'jspdf'],
    esbuildOptions: {
      loader: {
        '.keep': 'empty',
      },
    },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          codemirror: [
            '@codemirror/view',
            '@codemirror/state',
            '@codemirror/language',
            '@codemirror/commands',
            '@codemirror/autocomplete',
            '@codemirror/lint',
            '@codemirror/search',
            '@codemirror/legacy-modes/mode/stex',
            '@lezer/highlight',
          ],
          latex: ['latex.js', 'katex'],
          pdf: ['jspdf'],
          storage: ['idb', 'jszip'],
          collab: ['yjs', 'peerjs', 'diff'],
        },
      },
    },
  },
});
