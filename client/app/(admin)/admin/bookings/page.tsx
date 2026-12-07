'use client'

import { useState } from 'react'
import type { AdminBooking } from '@/lib/api'
import { useAdminBookings, useCancelAdminBooking } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { Modal } from '@/components/modal'
import { MassBookingModal } from '@/components/mass-booking-modal'
import { useToast } from '@/components/toast'
import { formatDate, timeRange } from '@/lib/utils'

const filters: Record<string, string> = {
  all: 'Semua tempahan',
  active: 'Aktif',
  completed: 'Selesai',
}

export default function AdminBookingsPage() {
  const [filter, setFilter] = useState('all')
  const { data: bookings = [] } = useAdminBookings(filter)
  const cancelBooking = useCancelAdminBooking()
  const { showToast } = useToast()
  const [cancelling, setCancelling] = useState<AdminBooking | null>(null)
  const [massOpen, setMassOpen] = useState(false)

  const confirmCancel = () => {
    if (!cancelling) return
    cancelBooking.mutate(cancelling.id, {
      onSuccess: () => {
        setCancelling(null)
        showToast('Tempahan dibatalkan', 'Masa ini tersedia untuk pasukan lain.')
      },
      onError: (error) => {
        setCancelling(null)
        showToast('Tidak dapat membatalkan', error.message, 'error')
      },
    })
  }

  return (
    <>
      <PageIntro
        eyebrow="Operasi"
        title="Daftar tempahan"
        subtitle="Cari rekod kampus lengkap, semak pemilikan, dan hapuskan konflik sebelum ia menjadi masalah."
        action={
          <button className="button-primary" type="button" onClick={() => setMassOpen(true)}>
            <Icon name="fa-calendar-plus" /> Tempahan pukal
          </button>
        }
      />
      <div className="mb-5 flex flex-wrap gap-2">
        {Object.entries(filters).map(([key, label]) => (
          <button
            key={key}
            className={filter === key ? 'button-primary' : 'button-secondary'}
            type="button"
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="table-wrap hidden md:block">
        <table className="data-table">
          <thead>
            <tr>
              <th>Venue</th>
              <th>Ditempah oleh</th>
              <th>Tarikh &amp; masa</th>
              <th>Status</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>
            {bookings.length ? (
              bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <strong>{booking.venueName}</strong>
                    <span className="mt-1 block text-[11px] text-slate-500">{booking.venueLocation}</span>
                  </td>
                  <td>
                    <strong>{booking.userName}</strong>
                    <span className="mt-1 block text-[11px] text-slate-500">{booking.userEmail}</span>
                  </td>
                  <td>
                    {formatDate(booking.bookingDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                    <span className="mono mt-1 block text-[11px] text-slate-500">
                      {timeRange(booking.startTime, booking.endTime)} · {booking.durationMin} minit
                    </span>
                  </td>
                  <td>
                    <Badge
                      label={booking.status === 'completed' ? 'Selesai' : 'Disahkan'}
                      tone={booking.status === 'completed' ? 'muted' : 'success'}
                      icon={booking.status === 'completed' ? 'fa-clock-rotate-left' : 'fa-circle-check'}
                    />
                  </td>
                  <td>
                    {booking.status === 'upcoming' ? (
                      <button
                        className="button-quiet"
                        type="button"
                        onClick={() => setCancelling(booking)}
                      >
                        <Icon name="fa-trash-can" /> Batal
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Diarkibkan</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5}>
                  <div className="py-10 text-center text-sm text-slate-500">Tiada tempahan untuk paparan ini.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {bookings.length ? (
          bookings.map((booking) => (
            <article key={booking.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-forest-950">{booking.venueName}</h3>
                  <p className="mt-1 text-xs text-slate-500">{booking.userName}</p>
                </div>
                <Badge
                  label={booking.status === 'completed' ? 'Selesai' : 'Disahkan'}
                  tone={booking.status === 'completed' ? 'muted' : 'success'}
                  icon={booking.status === 'completed' ? 'fa-clock-rotate-left' : 'fa-circle-check'}
                />
              </div>
              <div className="booking-meta mt-4">
                <span>
                  <Icon name="fa-calendar-day" />
                  {formatDate(booking.bookingDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span>
                  <Icon name="fa-clock" />
                  {timeRange(booking.startTime, booking.endTime)}
                </span>
              </div>
              {booking.status === 'upcoming' ? (
                <button className="button-quiet mt-3" type="button" onClick={() => setCancelling(booking)}>
                  <Icon name="fa-trash-can" /> Batal tempahan
                </button>
              ) : null}
            </article>
          ))
        ) : (
          <EmptyState title="Tiada tempahan padanan" text="Cuba penapis status lain." />
        )}
      </div>
      {cancelling ? (
        <Modal
          title="Batal tempahan ini?"
          subtitle="Tindakan ini tidak boleh dibatalkan."
          onClose={() => setCancelling(null)}
          footer={
            <>
              <button className="button-secondary" type="button" onClick={() => setCancelling(null)}>
                Kekalkan tempahan
              </button>
              <button className="button-danger" type="button" onClick={confirmCancel}>
                <Icon name="fa-trash-can" /> Batal tempahan
              </button>
            </>
          }
        >
          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <strong>{cancelling.venueName}</strong>
            <div className="mt-1 text-xs">
              {formatDate(cancelling.bookingDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} ·{' '}
              {timeRange(cancelling.startTime, cancelling.endTime)}
            </div>
            <div className="mt-1 text-xs">{cancelling.userName}</div>
          </div>
        </Modal>
      ) : null}
      {massOpen ? <MassBookingModal onClose={() => setMassOpen(false)} /> : null}
    </>
  )
}