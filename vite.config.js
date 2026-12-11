import { defineConfig } from 'vite';

// Vite config for the Turbo Racing web build that Capacitor wraps.
// `base: './'` makes asset paths relative so the game works when loaded
// from the local file system inside the Android WebView.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          cannon: ['cannon-es']
        }
      }
    }
  },
  server: {
    host: true,
    port: 5173
  }
});
