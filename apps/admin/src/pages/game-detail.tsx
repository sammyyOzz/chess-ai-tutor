import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/layout/admin-layout'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/ui/badge'
import { Board } from '@/components/board'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { deleteGame, getGame } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { count, dateTime, outcomeLabel, plural, titleCase } from '@/lib/format'

export default function GameDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const [confirming, setConfirming] = useState(false)
  const [ply, setPly] = useState<number | null>(null)

  const { data, error, isLoading } = useApi(() => getGame(id), [id])
  const game = data?.game

  const remove = async () => {
    try {
      await deleteGame(id)
      toast.success('Game deleted')
      navigate('/games')
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not delete the game')
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="h-72 animate-pulse rounded-xl bg-muted" />
      </div>
    )
  }

  if (error || !game) {
    return (
      <>
        <BackLink />
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          {error ?? 'Game not found'}
        </div>
      </>
    )
  }

  const moves = game.move_history
  const selected = ply === null ? null : moves[ply]
  /* Each stored move carries the position it produced, so scrubbing is a
     lookup rather than a replay — and a move written before that field
     existed simply falls back to the final position. */
  const shownFen = selected?.fen_after ?? game.fen
  const highlight: [string, string] | undefined = selected
    ? [selected.from_square, selected.to_square]
    : undefined

  return (
    <>
      <BackLink />

      <PageHeader
        title={`Game ${game.id.slice(0, 8)}`}
        subtitle={game.user ? `${game.user.username} · ${game.user.email}` : undefined}
        actions={
          <>
            <StatusBadge status={game.status} />
            <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
              <Trash2 className="size-3.5" />
              Delete game
            </Button>
          </>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[auto_1fr]">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-semibold text-foreground">
            {selected ? `After move ${ply! + 1}` : 'Final position'}
          </h2>
          <Board fen={shownFen} highlight={highlight} />
          <p className="mt-3 break-all font-mono text-[11px] text-muted-foreground">{shownFen}</p>
          {selected && (
            <button
              type="button"
              onClick={() => setPly(null)}
              className="mt-2 text-xs text-primary hover:underline"
            >
              Back to the final position
            </button>
          )}
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-foreground">Details</h2>
            <dl className="space-y-2 text-xs">
              <Row label="Game id" value={<span className="font-mono text-[11px]">{game.id}</span>} />
              <Row label="Status" value={titleCase(game.status)} />
              <Row label="Difficulty" value={titleCase(game.difficulty)} />
              <Row label="Result" value={outcomeLabel(game.outcome)} />
              <Row label="Moves" value={count(game.moves)} />
              <Row label="Taken back" value={count(game.undone_moves.length)} />
              <Row label="Started" value={dateTime(game.created_at)} />
              <Row label="Last move" value={dateTime(game.updated_at)} />
              {game.user && (
                <Row
                  label="Player"
                  value={
                    <Link to={`/users/${game.user.id}`} className="text-primary hover:underline">
                      {game.user.username}
                    </Link>
                  }
                />
              )}
            </dl>
            {game.user && (
              <Link
                to={`/games?user_id=${game.user.id}`}
                className="mt-3 inline-block text-xs text-primary hover:underline"
              >
                All games by this player →
              </Link>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-foreground">Moves</h2>
            {moves.length === 0 ? (
              <p className="text-xs text-muted-foreground">No moves played.</p>
            ) : (
              <ol className="max-h-80 space-y-0.5 overflow-y-auto pr-1">
                {moves.map((move, index) => (
                  <li key={index}>
                    <button
                      type="button"
                      onClick={() => setPly(index === ply ? null : index)}
                      className={
                        index === ply
                          ? 'flex w-full items-center gap-2 rounded-md bg-primary/10 px-2 py-1 text-left text-xs text-primary'
                          : 'flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
                      }
                    >
                      <span className="tabular w-6 shrink-0 text-right opacity-60">{index + 1}.</span>
                      <span className="font-mono">
                        {move.from_square}
                        {move.to_square}
                        {move.promotion ?? ''}
                      </span>
                      <span className="ml-auto text-[11px] opacity-60">
                        {index % 2 === 0 ? 'Player' : 'AI'}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}

            {game.undone_moves.length > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Taken back, waiting to be replayed
                </p>
                <ul className="space-y-0.5">
                  {game.undone_moves.map((move, index) => (
                    <li key={index} className="px-2 font-mono text-xs text-muted-foreground">
                      {move.from_square}
                      {move.to_square}
                      {move.promotion ?? ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete game ${game.id.slice(0, 8)}?`}
        description={`This permanently removes the game and its ${plural(game.moves, 'recorded move')}. It cannot be undone.`}
        confirmLabel="Delete game"
        destructive
        onConfirm={remove}
      />
    </>
  )
}

function BackLink() {
  return (
    <Link
      to="/games"
      className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      All games
    </Link>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right font-medium text-foreground">{value}</dd>
    </div>
  )
}
