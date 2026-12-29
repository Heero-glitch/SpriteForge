import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import pkg from './package.json';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  base: './', // funciona em subpastas (GitHub Pages) e dentro do APK
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon-192.png', 'icon-512.png', 'icon-maskable.png'],
      manifest: {
        name: 'SpriteForge Studio',
        short_name: 'SpriteForge',
        description: 'Editor de sprites 2D para jogos',
        lang: 'pt-BR',
        id: './',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        start_url: './',
        scope: './',
        background_color: '#17140f',
        theme_color: '#231f18',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
