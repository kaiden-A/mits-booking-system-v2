'use client'

import { useAdminKeys } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro, StatCard } from '@/components/ui'
import { useToast } from '@/components/toast'

function downloadCsv(rows: { venue: string; holder: string; takenAt: string; returnedAt: string }[]) {
  const csv = [
    'Venue,Holder,Taken at,Returned at',
    ...rows.map((item) => `"${item.venue}","${item.holder}","${item.takenAt}","${item.returnedAt}"`),
  ].join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  link.download = 'mits-key-history.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

export default function AdminKeysPage() {
  const { data } = useAdminKeys()
  const { showToast } = useToast()
  const keys = data?.keys ?? []
  const history = data?.history ?? []

  const handleExport = () => {
    downloadCsv(
      history.map((item) => ({
        venue: item.venue,
        holder: item.holder,
        takenAt: item.takenAt,
        returnedAt: item.returnedAt,
      }))
    )
    showToast('Export ready', 'Key history downloaded as a CSV file.')
  }

  return (
    <>
      <PageIntro
        eyebrow="Access control"
        title="Key storage"
        subtitle="See which physical keys are ready, in use, or still waiting to be returned."
      />
      <div className="stat-grid mb-7">
        <StatCard icon="fa-key" value={data?.stats.total ?? 0} label="Total keys" />
        <StatCard icon="fa-unlock-keyhole" value={data?.stats.available ?? 0} label="Available now" />
        <StatCard icon="fa-lock" value={data?.stats.checkedOut ?? 0} label="Checked out" />
      </div>
      <div className="grid gap-7 xl:grid-cols-[1fr_0.85fr]">
        <section className="card p-5 sm:p-7">
          <div className="section-heading">
            <h2>Live key board</h2>
            <Badge label="Updates live" tone="success" icon="fa-signal" />
          </div>
          <div>
            {keys.length ? (
              keys.map((key) => (
                <div key={key.id} className="key-row">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                        key.status === 'checked_out' ? 'bg-amber-50 text-gold-700' : 'bg-forest-50 text-forest-700'
                      }`}
                    >
                      <Icon name={key.status === 'checked_out' ? 'fa-lock' : 'fa-key'} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate">{key.venueName}</h3>
                      <p>
                        {key.status === 'checked_out'
                          ? `With ${key.holder ?? 'a colleague'}${key.takenAt ? ` · ${new Date(key.takenAt).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`
                          : 'Ready at the office'}
                      </p>
                    </div>
                  </div>
                  <Badge
                    label={key.status === 'checked_out' ? 'Checked out' : 'Available'}
                    tone={key.status === 'checked_out' ? 'gold' : 'success'}
                    icon={key.status === 'checked_out' ? 'fa-lock' : 'fa-unlock'}
                  />
                </div>
              ))
            ) : (
              <EmptyState title="No keys yet" text="Keys appear automatically when venues are created." />
            )}
          </div>
        </section>
        <section className="card p-5 sm:p-7">
          <div className="section-heading">
            <h2>Recent returns</h2>
            <button className="button-quiet" type="button" onClick={handleExport}>
              <Icon name="fa-download" /> Export
            </button>
          </div>
          <div>
            {history.length ? (
              history.map((item) => (
                <div key={item.id} className="key-row">
                  <div>
                    <h3>{item.venue}</h3>
                    <p>
                      {item.holder} · returned{' '}
                      {new Date(item.returnedAt).toLocaleString('en-GB', {
                        timeZone: 'Asia/Kuala_Lumpur',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <Badge label="Returned" tone="muted" icon="fa-clock-rotate-left" />
                </div>
              ))
            ) : (
              <EmptyState title="Nothing returned yet" text="Key returns will appear here." />
            )}
          </div>
        </section>
      </div>
    </>
  )
}