import { Link } from 'react-router-dom'
import ComingSoon from './coming-soon'
import Logo from './logo'

const columns = [
  {
    title: 'Product',
    links: [
      { label: 'Play', to: '/game' },
      { label: 'Pricing', to: '/pricing' },
      { label: 'Features', to: '/#features' },
      { label: 'Game preview', to: '/#play' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', to: '/login' },
      { label: 'Create an account', to: '/register' },
    ],
  },
]

/* Named rather than linked: none of these exist yet. */
const planned = ['Tournaments', 'Leaderboards', 'Puzzles', 'Mobile apps']

function FooterLink({ label, to }: { label: string; to: string }) {
  const className = 'text-sm text-muted-foreground transition-colors hover:text-foreground'

  return to.startsWith('#') ? (
    <a href={to} className={className}>
      {label}
    </a>
  ) : (
    <Link to={to} className={className}>
      {label}
    </Link>
  )
}

function Footer() {
  return (
    <footer id="about" className="border-t border-border">
      <div className="mx-auto max-w-[1600px] px-6 lg:px-10 py-12">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr_1.4fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-[17rem] text-sm leading-relaxed text-muted-foreground">
              Play Stockfish with an AI tutor beside you that explains every move, in writing
              or out loud.
            </p>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <h3 className="text-sm font-semibold text-foreground">{column.title}</h3>
              <ul className="mt-4 space-y-3">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <FooterLink {...link} />
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-semibold text-foreground">On the way</h3>
              <ComingSoon />
            </div>
            <ul className="mt-4 space-y-3">
              {planned.map((item) => (
                <li key={item} className="text-sm text-muted-foreground/70">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-6">
          <p className="text-xs text-muted-foreground">
            &copy; 2026 The Chess Tutor. Built on Stockfish.
          </p>
        </div>
      </div>
    </footer>
  )
}

export default Footer
