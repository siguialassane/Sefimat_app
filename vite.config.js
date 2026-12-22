import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
const projectDirectory = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (command === 'build') {
    const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'].filter(key => !env[key]?.trim());
    if (missing.length) throw new Error(`Configuration Supabase absente pour la compilation : ${missing.join(', ')}`);
  }
  return {
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(projectDirectory, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/v2-[name]-[hash].js',
        chunkFileNames: 'assets/v2-[name]-[hash].js',
        assetFileNames: 'assets/v2-[name]-[hash][extname]',
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'form-vendor': ['react-hook-form', 'zod', '@hookform/resolvers/zod'],
          'ui-vendor': ['lucide-react', 'framer-motion', 'sonner'],
        },
      },
    },
  },
  server: {
    port: 3040,
  },
  }
})
