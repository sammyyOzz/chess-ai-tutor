import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/layout/admin-layout'
import { Column, DataTable, Pagination } from '@/components/data-table'
import { listSupportMessages } from '@/api/admin'
import { useApi } from '@/hooks/use-api'
import { dateTime } from '@/lib/format'
import type { SupportMessage } from '@/types'

export default function SupportPage() {
  const [page, setPage] = useState(1)
  const pageSize = 25
  const { data, error, isLoading, isStale } = useApi(
    () => listSupportMessages(page, pageSize),
    [page]
  )

  const columns: Column<SupportMessage>[] = [
    {
      key: 'sender',
      label: 'From',
      render: (item) => (
        <div className="min-w-0">
          <Link to={`/users/${item.user.id}`} className="text-sm font-medium text-primary hover:underline">
            {item.user.username}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{item.user.email}</p>
        </div>
      ),
    },
    {
      key: 'subject',
      label: 'Subject',
      render: (item) => <span className="font-medium text-foreground">{item.subject || '—'}</span>,
    },
    {
      key: 'message',
      label: 'Message',
      render: (item) => (
        <p className="max-w-140 whitespace-pre-wrap wrap-break-word text-sm text-foreground">{item.message}</p>
      ),
    },
    {
      key: 'created_at',
      label: 'Received',
      render: (item) => <span className="whitespace-nowrap text-xs text-muted-foreground">{dateTime(item.created_at)}</span>,
    },
  ]

  return (
    <>
      <PageHeader title="Support" subtitle="Messages sent by players" />
      <DataTable
        columns={columns}
        rows={data?.messages ?? []}
        rowKey={(item) => item.id}
        isLoading={isLoading}
        isStale={isStale}
        error={error}
        emptyMessage="No support messages yet"
      />
      {data && <Pagination page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} />}
    </>
  )
}