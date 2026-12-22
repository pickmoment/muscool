import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Route components stay separate via import(). Only group stable shared dependencies,
// so editor-only features never get pulled into a launch or library visit.
function sharedChunk(id: string) {
  const path = id.replaceAll('\\', '/');
  if (path.includes('/node_modules/lucide-react/')) return 'icons';
  if (
    /\/node_modules\/(react|react-dom|scheduler)\//.test(path) ||
    path.includes('commonjsHelpers')
  )
    return 'react';
  if (path.includes('/src/content/')) return 'curriculum';
  if (
    /\/src\/music\/(arrangement|backing|bassline|chords|instruments|meter|model|orchestra|orchestraNotes|pitches|rhythmPractice|song|texture)\.ts$/.test(
      path,
    )
  )
    return 'music';
  if (
    /\/src\/audio\/(engine|playbackCursor|playbackLevels|score|timbres|useTransport)\.ts$/.test(
      path,
    )
  )
    return 'audio';
  // The engine dynamically imports the sampler. Its preloader must not import the app.
  if (path.endsWith('vite/preload-helper.js')) return 'preload';
  if (path.endsWith('/src/storage/database.ts')) return 'storage';
  if (path.endsWith('/src/shared/zip.ts')) return; // Load ZIP support with StemExport.
  if (/\/src\/shared\/.*\.tsx?$/.test(path)) return 'ui';
}

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    manifest: true,
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks: sharedChunk,
        entryFileNames: 'assets/app/[name]-[hash].js',
        chunkFileNames({ name, isDynamicEntry }) {
          if (name === 'react' || name === 'icons') return 'assets/vendor/[name]-[hash].js';
          if (name === 'music' || name === 'audio') return 'assets/engine/[name]-[hash].js';
          if (isDynamicEntry || name === 'curriculum') return 'assets/features/[name]-[hash].js';
          return 'assets/shared/[name]-[hash].js';
        },
        assetFileNames({ names }) {
          const name = names[0] ?? '';
          if (name.endsWith('.css')) return 'assets/styles/[name]-[hash][extname]';
          if (/\.woff2?$/.test(name)) return 'assets/fonts/[name]-[hash][extname]';
          return 'assets/media/[name]-[hash][extname]';
        },
      },
    },
  },
});
