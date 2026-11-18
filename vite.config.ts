/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallbackDenylist: [/^\/json\//] },
      manifest: {
        name: 'frequency — internet radio of codereimagine',
        short_name: 'frequency', display: 'standalone',
        theme_color: '#2a180e', background_color: '#2a180e',
        scope: './', start_url: './',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    }),
  ],
  base: './',
  preview: { allowedHosts: true },
  build: { modulePreload: { polyfill: false } },
  test: { environment: 'node' },
});
