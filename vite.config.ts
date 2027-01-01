import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative Pfade: läuft unter jeder Adresse, auch in einem Unterordner (z. B. GitHub Pages).
  base: './',
  plugins: [
    vue(),
    vuetify({ autoImport: true }),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['geraete/*.webp', 'icons/*'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,webp,png,svg,woff2}'],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: 'kays-fitness-app',
        name: 'Kays FitnessApp',
        short_name: 'FitnessApp',
        description: 'Persönliche Trainingsplanung und Trainingsdokumentation',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0f1311',
        theme_color: '#0f1311',
        categories: ['fitness', 'health'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
