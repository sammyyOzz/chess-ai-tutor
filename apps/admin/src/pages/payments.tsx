import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/layout/admin-layout'
import { Column, DataTable, FilterBar, Pagination, SearchInput, Select } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { StatTile } from '@/components/stat-tile'
import { RevenueChart } from '@/components/charts/revenue-chart'
import { getOverview, getTimeseries, listPayments } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { useDebounced } from '@/hooks/use-debounced'
import { count, dateTime, money, plural, titleCase } from '@/lib/format'
import type { AdminPayment } from '@/types'

export default function PaymentsPage() {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [paymentStatus, setPaymentStatus] = useState('all')
  const [interval, setInterval] = useState('all')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebounced(search)

  useEffect(() => setPage(1), [debouncedSearch, paymentStatus, interval])

  const { data, error, isLoading, isStale } = useApi(
    () =>
      listPayments({
        search: debouncedSearch,
        payment_status: paymentStatus,
        interval,
        page,
        page_size: 25,
      }),
    [debouncedSearch, paymentStatus, interval, page]
  )

  const overview = useApi(() => getOverview(), [])
  const timeseries = useApi(() => getTimeseries(90), [])

  const stats = overview.data?.revenue
  const currency = data?.currency ?? stats?.currency ?? 'USD'

  const columns: Column<AdminPayment>[] = [
    {
      key: 'reference',
      label: 'Reference',
      render: (payment) => <span className="font-mono text-xs">{payment.reference}</span>,
    },
    {
      key: 'user',
      label: 'Account',
      render: (payment) =>
        payment.user ? (
          <div className="min-w-0">
            <p className="truncate text-sm text-foreground">{payment.user.username}</p>
            <p className="truncate text-xs text-muted-foreground">{payment.user.email}</p>
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'amount',
      label: 'Amount',
      numeric: true,
      render: (payment) => money(payment.amount, payment.currency),
    },
    {
      key: 'interval',
      label: 'Plan',
      render: (payment) => (
        <span className="text-xs text-muted-foreground">
          {payment.interval ? titleCase(payment.interval) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (payment) => (
        <Badge tone={payment.status === 'success' ? 'good' : 'critical'}>{titleCase(payment.status)}</Badge>
      ),
    },
    {
      key: 'created',
      label: 'Date',
      render: (payment) => <span className="text-xs text-muted-foreground">{dateTime(payment.created_at)}</span>,
    },
  ]

  return (
    <>
      <PageHeader title="Revenue" subtitle="Every Paystack transaction recorded against an account" />

      <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Gross revenue"
          value={stats ? money(stats.gross_total, currency, true) : '—'}
          hint={stats ? `${plural(stats.payments_succeeded, 'successful payment')}` : undefined}
        />
        <StatTile
          label="Last 30 days"
          value={stats ? money(stats.gross_30d, currency, true) : '—'}
          hint={stats ? `${money(stats.gross_7d, currency, true)} in the last 7` : undefined}
        />
        <StatTile
          label="MRR"
          value={stats ? money(stats.mrr, currency, true) : '—'}
          hint={
            stats
              ? `${count(stats.monthly_subs)} monthly · ${count(stats.quarterly_subs)} quarterly`
              : undefined
          }
        />
        <StatTile
          label="Failed payments"
          value={stats ? count(stats.payments_failed) : '—'}
          // A rise in failures is bad news, so the delta colouring flips.
          upIsGood={false}
          hint="Declines and abandoned checkouts"
        />
      </section>

      {stats && stats.by_currency.length > 1 && (
        <p className="mb-4 rounded-lg border border-[#fab219]/30 bg-[#fab219]/5 px-3 py-2 text-xs text-[#fab219]">
          Payments exist in more than one currency (
          {stats.by_currency.map((row) => `${row.currency} ${money(row.gross, row.currency)}`).join(', ')}
          ). Totals above are summed across them and are not a meaningful single figure — read the
          per-currency numbers instead.
        </p>
      )}

      <section className="mb-5">
        <RevenueChart
          series={timeseries.data?.series ?? []}
          currency={timeseries.data?.currency ?? currency}
          stale={timeseries.isStale}
        />
      </section>

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Reference, email or username" />
        <Select
          label="Status"
          value={paymentStatus}
          onChange={setPaymentStatus}
          options={[
            { value: 'all', label: 'Any status' },
            { value: 'success', label: 'Successful' },
            { value: 'failed', label: 'Failed' },
          ]}
        />
        <Select
          label="Plan"
          value={interval}
          onChange={setInterval}
          options={[
            { value: 'all', label: 'Any plan' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'quarterly', label: 'Quarterly' },
          ]}
        />
        {data && (
          <span className="ml-auto text-xs text-muted-foreground">
            Filtered total:{' '}
            <span className="tabular font-medium text-foreground">
              {money(data.filtered_gross, currency)}
            </span>
          </span>
        )}
      </FilterBar>

      <DataTable
        columns={columns}
        rows={data?.payments ?? []}
        rowKey={(payment) => payment.id}
        onRowClick={(payment) => payment.user && navigate(`/users/${payment.user.id}`)}
        isLoading={isLoading}
        isStale={isStale}
        error={error}
        emptyMessage="No payments match these filters"
      />

      {data && <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
    </>
  )
}
