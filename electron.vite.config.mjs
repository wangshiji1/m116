import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  main: {
    entry: {
      index: 'src/main/index.js'
    },
    build: {
      outDir: 'out/main',
      rollupOptions: {
        input: {
          index: resolve('src/main/index.js')
        },
        output: {
          manualChunks: undefined
        }
      }
    }
  },
  preload: {
    entry: 'src/preload/index.js',
    build: {
      outDir: 'out/preload'
    }
  },
  renderer: {
    root: resolve('src/renderer'),
    build: {
      outDir: 'out/renderer',
      rollupOptions: {
        input: {
          main: resolve('src/renderer/index.html')
        }
      }
    },
    plugins: [vue()]
  }
})
