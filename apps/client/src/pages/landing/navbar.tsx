import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Logo from './logo'
import { useAuth } from '@/context/auth-context'

// Root-relative so the section links still work from /pricing, which shares
// this navbar but has none of those sections on it.
const links: { label: string; href?: string; to?: string }[] = [
  { label: 'Home', href: '/#home' },
  { label: 'Features', href: '/#features' },
  { label: 'Preview', href: '/#play' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'About', href: '/#about' },
]

function Navbar() {
  const [open, setOpen] = useState(false)
  const isPricing = useLocation().pathname === '/pricing'
  const { isAuthenticated } = useAuth()

  return (
    <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-6 lg:px-10">
        <Link to="/">
          <Logo />
        </Link>

        <ul className="hidden items-center gap-8 md:flex">
          {links.map((link, i) => (
            <li key={link.label}>
              {link.to ? (
                <Link
                  to={link.to}
                  className={`text-sm transition-colors ${
                    isPricing
                      ? 'border-b-2 border-primary pb-1 text-primary'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  href={link.href}
                  className={
                    i === 0 && !isPricing
                      ? 'border-b-2 border-primary pb-1 text-sm text-primary'
                      : 'text-sm text-muted-foreground transition-colors hover:text-foreground'
                  }
                >
                  {link.label}
                </a>
              )}
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-3 md:flex">
          {/* <Moon className="size-[18px] text-muted-foreground" /> */}
          {isAuthenticated ? (
            <Button
              asChild
              size="lg"
              className="bg-linear-to-r from-[#4066f9] to-[#625bfa] px-5 text-white hover:opacity-90"
            >
              <Link to="/game">Your games</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="outline" size="lg" className="ml-1 border-[#474b59] px-5">
                <Link to="/login">Login</Link>
              </Button>
              <Button
                asChild
                size="lg"
                className="bg-linear-to-r from-[#4066f9] to-[#625bfa] px-5 text-white hover:opacity-90"
              >
                <Link to="/register">Sign Up</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle menu"
          onClick={() => setOpen(!open)}
          className="text-foreground md:hidden"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>

      {open && (
        <div className="border-t border-border/60 px-6 py-4 md:hidden">
          <ul className="flex flex-col gap-4">
            {links.map((link) => (
              <li key={link.label}>
                {link.to ? (
                  <Link
                    to={link.to}
                    onClick={() => setOpen(false)}
                    className="text-sm text-muted-foreground"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="text-sm text-muted-foreground"
                  >
                    {link.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex gap-3">
            {isAuthenticated ? (
              <Button
                asChild
                size="lg"
                className="flex-1 bg-linear-to-r from-[#4066f9] to-[#625bfa] text-white"
              >
                <Link to="/game">Your games</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="outline" size="lg" className="flex-1 border-[#474b59]">
                  <Link to="/login">Login</Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  className="flex-1 bg-linear-to-r from-[#4066f9] to-[#625bfa] text-white"
                >
                  <Link to="/register">Sign Up</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
