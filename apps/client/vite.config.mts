import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from "path"
import tailwindcss from "@tailwindcss/vite"

// Canonical, og:image and sitemap URLs have to be absolute, and the origin is
// only known at deploy time. This bakes it into index.html and writes the two
// crawler files that need it. Set VITE_SITE_URL; without it the build falls
// back to the dev origin, which keeps local previews valid markup.
function seoUrls(siteUrl: string): Plugin {
  return {
    name: 'seo-urls',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
    generateBundle() {
      // Only the landing and pricing pages are worth indexing: the rest is
      // behind sign-in.
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: [
          'User-agent: *',
          'Disallow: /login',
          'Disallow: /register',
          'Disallow: /game',
          'Disallow: /billing',
          '',
          `Sitemap: ${siteUrl}/sitemap.xml`,
          '',
        ].join('\n'),
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          `  <url><loc>${siteUrl}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
          `  <url><loc>${siteUrl}/pricing</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`,
          '</urlset>',
          '',
        ].join('\n'),
      })
    },
  }
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  // The fallback below is fine for local previews but would bake localhost
  // into the canonical tag, og:image and sitemap of a real deploy.
  if (command === 'build' && mode === 'production' && !env.VITE_SITE_URL) {
    throw new Error('VITE_SITE_URL is unset: a production build needs the public origin.')
  }
  const siteUrl = (env.VITE_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '')

  return {
    plugins: [react(), tailwindcss(), seoUrls(siteUrl)],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
})
