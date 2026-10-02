import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/layout/admin-layout'
import { Column, DataTable, FilterBar, Pagination, SearchInput, Select } from '@/components/data-table'
import { StatusBadge } from '@/components/ui/badge'
import { listGames } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { useDebounced } from '@/hooks/use-debounced'
import { count, outcomeLabel, relative, titleCase } from '@/lib/format'
import type { AdminGame } from '@/types'

export default function GamesPage() {
  const navigate = useNavigate()
  // Set when arriving from a user's page, so "their games" is a real link
  // rather than a filter the operator has to rebuild by hand.
  const [params] = useSearchParams()
  const userId = params.get('user_id') ?? ''

  const [search, setSearch] = useState('')
  const [gameStatus, setGameStatus] = useState('all')
  const [difficulty, setDifficulty] = useState('all')
  const [sort, setSort] = useState('updated_at')
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebounced(search)

  useEffect(() => setPage(1), [debouncedSearch, gameStatus, difficulty, sort, direction, userId])

  const { data, error, isLoading, isStale } = useApi(
    () =>
      listGames({
        search: debouncedSearch,
        game_status: gameStatus,
        difficulty,
        user_id: userId,
        sort,
        direction,
        page,
        page_size: 25,
      }),
    [debouncedSearch, gameStatus, difficulty, userId, sort, direction, page]
  )

  const handleSort = (key: string) => {
    if (key === sort) setDirection((current) => (current === 'desc' ? 'asc' : 'desc'))
    else {
      setSort(key)
      setDirection('desc')
    }
  }

  const columns: Column<AdminGame>[] = [
    {
      key: 'id',
      label: 'Game',
      render: (game) => <span className="font-mono text-xs">{game.id.slice(0, 8)}</span>,
    },
    {
      key: 'user',
      label: 'Player',
      render: (game) =>
        game.user ? (
          <div className="min-w-0">
            <p className="truncate text-sm text-foreground">{game.user.username}</p>
            <p className="truncate text-xs text-muted-foreground">{game.user.email}</p>
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'status', label: 'Status', render: (game) => <StatusBadge status={game.status} /> },
    {
      key: 'difficulty',
      label: 'Difficulty',
      render: (game) => <span className="text-xs text-muted-foreground">{titleCase(game.difficulty)}</span>,
    },
    { key: 'moves', label: 'Moves', numeric: true, sortKey: 'moves', render: (game) => count(game.moves) },
    {
      key: 'outcome',
      label: 'Result',
      render: (game) => <span className="text-xs text-muted-foreground">{outcomeLabel(game.outcome)}</span>,
    },
    {
      key: 'updated',
      label: 'Updated',
      sortKey: 'updated_at',
      render: (game) => <span className="text-xs text-muted-foreground">{relative(game.updated_at)}</span>,
    },
    {
      key: 'created',
      label: 'Started',
      sortKey: 'created_at',
      render: (game) => <span className="text-xs text-muted-foreground">{relative(game.created_at)}</span>,
    },
  ]

  return (
    <>
      <PageHeader
        title="Games"
        subtitle={
          userId
            ? 'Filtered to one account — clear the filter to see every game'
            : data
              ? `${count(data.total)} games recorded`
              : 'Every game on the deployment'
        }
        actions={
          userId ? (
            <button
              type="button"
              onClick={() => navigate('/games')}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Clear player filter
            </button>
          ) : undefined
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Game id, player email or username" />
        <Select
          label="Status"
          value={gameStatus}
          onChange={setGameStatus}
          options={[
            { value: 'all', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'completed', label: 'Completed' },
            { value: 'abandoned', label: 'Abandoned' },
          ]}
        />
        <Select
          label="Difficulty"
          value={difficulty}
          onChange={setDifficulty}
          options={[
            { value: 'all', label: 'Any difficulty' },
            ...(data?.difficulties ?? []).map((level) => ({ value: level, label: titleCase(level) })),
          ]}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={data?.games ?? []}
        rowKey={(game) => game.id}
        onRowClick={(game) => navigate(`/games/${game.id}`)}
        isLoading={isLoading}
        isStale={isStale}
        error={error}
        emptyMessage="No games match these filters"
        sort={sort}
        direction={direction}
        onSort={handleSort}
      />

      {data && <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
    </>
  )
}
