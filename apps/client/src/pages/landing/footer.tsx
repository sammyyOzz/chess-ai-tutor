import Logo from './logo'

const columns = [
  { title: 'Product', links: ['Play', 'Learn', 'Features', 'Pricing'] },
  { title: 'Community', links: ['Tournaments', 'Leaderboards', 'Forums', 'Blog'] },
  { title: 'Support', links: ['Help Center', 'Contact Us', 'Privacy Policy', 'Terms of Service'] },
]

const socials = [
  {
    name: 'X',
    path: 'M18.9 2H22l-6.8 7.8L23 22h-6.3l-4.9-6.4L6.1 22H3l7.3-8.3L2.6 2H9l4.4 5.8L18.9 2Zm-1.1 18h1.7L8.3 3.8H6.5L17.8 20Z',
  },
  {
    name: 'Discord',
    path: 'M19.3 5.3A16 16 0 0 0 15.4 4l-.2.4a15 15 0 0 1 3.5 1.6 13.5 13.5 0 0 0-11.4 0A15 15 0 0 1 10.8 4.4L10.6 4a16 16 0 0 0-3.9 1.3C4.2 9 3.5 12.7 3.9 16.3a16 16 0 0 0 4.8 2.4l1-1.6a10 10 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 9.8 0l.4.3a10 10 0 0 1-1.6.8l1 1.6a16 16 0 0 0 4.8-2.4c.5-4.2-.6-7.9-2.6-11ZM9.4 14.1c-.9 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Zm5.2 0c-.9 0-1.7-.9-1.7-2s.8-2 1.7-2 1.7.9 1.7 2-.7 2-1.7 2Z',
  },
  {
    name: 'YouTube',
    path: 'M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8A26 26 0 0 0 2 12c0 1.6.1 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.3-1.6.4-3.2.4-4.8s-.1-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z',
  },
  {
    name: 'Facebook',
    path: 'M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12Z',
  },
]

function Footer() {
  return (
    <footer id="about" className="border-t border-border">
      <div className="mx-auto max-w-[1600px] px-6 lg:px-10 py-12">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-[15rem] text-sm leading-relaxed text-muted-foreground">
              The most intelligent way to play, learn, and master chess.
            </p>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold text-foreground">{column.title}</h3>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link}>
                    <a
                      href="#"
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 className="text-sm font-semibold text-foreground">Follow Us</h3>
            <div className="mt-4 flex gap-3">
              {socials.map((social) => (
                <a
                  key={social.name}
                  href="#"
                  aria-label={social.name}
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="size-4">
                    <path d={social.path} />
                  </svg>
                </a>
              ))}
            </div>
            <p className="mt-6 text-xs text-muted-foreground">
              &copy; 2024 AI Chess. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer
