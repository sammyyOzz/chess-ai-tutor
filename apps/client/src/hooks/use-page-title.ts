import { useEffect } from 'react'

/* index.html carries the title crawlers and link previews read. Client routing
   never touches it, so each route sets its own and the landing page puts the
   original back. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}

/* Every route is served the same index.html, so they all inherit the landing
   page's canonical and description. Left alone, Google reads /pricing as a
   duplicate of /. Public routes call this to correct both; omitting the
   description restores the one index.html shipped with. */
const defaultDescription =
  document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ?? ''

export function usePageSeo(path: string, description?: string) {
  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/+$/, '')
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (canonical) canonical.href = `${siteUrl}${path}`

    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (meta) meta.content = description ?? defaultDescription
  }, [path, description])
}
