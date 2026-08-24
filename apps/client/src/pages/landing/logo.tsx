import { cn } from '@/lib/utils'

function KnightMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="knight-mark" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#8f80fb" />
          <stop offset="100%" stopColor="#4066f9" />
        </linearGradient>
      </defs>
      <g fill="url(#knight-mark)">
        <path d="M12.1 1.4 13.4 3.6c5.9 1.3 10.3 6.6 10.3 12.9v7.1H10.5v-3.4c0-2 .7-3.8 1.9-5.2l-1-2-2.4 2.4c-.8.8-1.9 1.3-3.1 1.3-1.3 0-2.4-1.1-2.4-2.4 0-1.4.6-2.7 1.5-3.9C7 8.8 8.9 6 9.8 2.8Z" />
        <path d="M8.7 25.1h14.6c.9 0 1.7.5 2 1.3l1.3 2.8c.3.7-.2 1.4-.9 1.4H6.3c-.7 0-1.2-.7-.9-1.4l1.3-2.8c.3-.8 1.1-1.3 2-1.3Z" />
      </g>
    </svg>
  )
}

function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <KnightMark className="size-7" />
      <span className="text-lg font-bold tracking-wide">
        <span className="bg-linear-to-r from-[#8f80fb] to-[#4066f9] bg-clip-text text-transparent">
          AI
        </span>{' '}
        <span className="text-foreground">CHESS</span>
      </span>
    </div>
  )
}

export default Logo
