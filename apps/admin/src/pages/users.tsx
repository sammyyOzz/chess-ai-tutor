import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/layout/admin-layout'
import { Column, DataTable, FilterBar, Pagination, SearchInput, Select } from '@/components/data-table'
import { Badge, PlanBadge } from '@/components/ui/badge'
import { listUsers } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { useDebounced } from '@/hooks/use-debounced'
import { count, date, money, relative } from '@/lib/format'
import type { AdminUser } from '@/types'

export default function UsersPage() {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [plan, setPlan] = useState('all')
  const [role, setRole] = useState('all')
  const [account, setAccount] = useState('all')
  const [sort, setSort] = useState('created_at')
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebounced(search)

  // Any change to the filters invalidates the page number: page 4 of the old
  // result set is meaningless against the new one, and often empty.
  useEffect(() => setPage(1), [debouncedSearch, plan, role, account, sort, direction])

  const { data, error, isLoading, isStale } = useApi(
    () => listUsers({ search: debouncedSearch, plan, role, account, sort, direction, page, page_size: 25 }),
    [debouncedSearch, plan, role, account, sort, direction, page]
  )

  const currency = data?.currency ?? 'USD'

  const handleSort = (key: string) => {
    if (key === sort) setDirection((current) => (current === 'desc' ? 'asc' : 'desc'))
    else {
      setSort(key)
      setDirection('desc')
    }
  }

  const columns: Column<AdminUser>[] = [
    {
      key: 'user',
      label: 'User',
      sortKey: 'email',
      render: (user) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{user.username}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      label: 'Plan',
      render: (user) => (
        <div className="flex flex-wrap items-center gap-1">
          {/* A pro column with a free entitlement is a lapsed subscription —
              worth showing as its own state rather than flattening to "Free". */}
          <PlanBadge
            plan={user.effective_plan}
            lapsed={user.plan === 'pro' && user.effective_plan === 'free'}
          />
          {user.role === 'admin' && <Badge tone="accent">Admin</Badge>}
          {!user.is_active && <Badge tone="critical">Disabled</Badge>}
        </div>
      ),
    },
    {
      key: 'auth',
      label: 'Sign-in',
      render: (user) => (
        <span className="text-xs text-muted-foreground">
          {user.auth_methods.length ? user.auth_methods.join(' + ') : '—'}
        </span>
      ),
    },
    { key: 'games', label: 'Games', numeric: true, sortKey: 'games', render: (user) => count(user.games) },
    {
      key: 'spend',
      label: 'Spend',
      numeric: true,
      sortKey: 'spend',
      render: (user) => (user.total_spend ? money(user.total_spend, currency) : '—'),
    },
    {
      key: 'last_active',
      label: 'Last active',
      sortKey: 'last_active',
      render: (user) => <span className="text-xs text-muted-foreground">{relative(user.last_active_at)}</span>,
    },
    {
      key: 'joined',
      label: 'Joined',
      sortKey: 'created_at',
      render: (user) => <span className="text-xs text-muted-foreground">{date(user.created_at)}</span>,
    },
  ]

  return (
    <>
      <PageHeader
        title="Users"
        subtitle={data ? `${count(data.total)} accounts` : 'Every registered account'}
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Email, username or id" />
        <Select
          label="Plan"
          value={plan}
          onChange={setPlan}
          options={[
            { value: 'all', label: 'All plans' },
            { value: 'pro', label: 'Pro' },
            { value: 'free', label: 'Free' },
          ]}
        />
        <Select
          label="Role"
          value={role}
          onChange={setRole}
          options={[
            { value: 'all', label: 'All roles' },
            { value: 'admin', label: 'Admins' },
            { value: 'user', label: 'Players' },
          ]}
        />
        <Select
          label="Status"
          value={account}
          onChange={setAccount}
          options={[
            { value: 'all', label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={data?.users ?? []}
        rowKey={(user) => user.id}
        onRowClick={(user) => navigate(`/users/${user.id}`)}
        isLoading={isLoading}
        isStale={isStale}
        error={error}
        emptyMessage="No accounts match these filters"
        sort={sort}
        direction={direction}
        onSort={handleSort}
      />

      {data && <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
    </>
  )
}
