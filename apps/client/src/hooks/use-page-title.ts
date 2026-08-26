import { useEffect } from 'react'

/* index.html carries the title crawlers and link previews read. Client routing
   never touches it, so each route sets its own and the landing page puts the
   original back. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}
