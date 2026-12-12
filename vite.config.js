import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Fills %SITE_URL% in index.html with the deployed address (set by the deploy
 * workflow), because link previews need a full URL for their image.
 * Locally it stays relative.
 */
function siteUrl() {
  const url = process.env.SITE_URL ?? ''
  return { name: 'satsops-site-url', transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', url) }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; the deploy workflow sets BASE_PATH.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss(), siteUrl()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    css: false,
  },
})
