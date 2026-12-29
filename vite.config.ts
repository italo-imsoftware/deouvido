import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

// Para hospedar em subpasta (ex.: GitHub Pages): BASE_PATH=/deouvido/ npm run build
const base = process.env.BASE_PATH ?? '/'

// https://vite.dev/config/
export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a versão nova só entra quando o usuário toca em "Atualizar",
      // para não recarregar a página no meio de um exercício.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'De Ouvido',
        short_name: 'De Ouvido',
        description: 'Treino de ouvido para cavaquinho: achar o tom e conduzir pelo campo harmônico.',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#f6f2ea',
        theme_color: '#f6f2ea',
        categories: ['music', 'education'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // O plugin já acrescenta o manifest, os ícones dele e os `includeAssets`.
        // Os pacotes de músicas de public/songs também ficam guardados, para importar sem rede.
        globPatterns: ['**/*.{js,css,html}', 'songs/*.json'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
