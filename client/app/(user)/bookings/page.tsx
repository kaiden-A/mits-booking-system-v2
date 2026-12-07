'use client'

import { useState } from 'react'
import type { Booking } from '@/lib/api'
import { useCancelReservation, useMyBookings } from '@/lib/api'
import { BookingCard, EmptyState, Icon, PageIntro } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'
import { formatLongDate, timeRange } from '@/lib/utils'

export default function BookingsPage() {
  const { data: bookings = [] } = useMyBookings()
  const cancelReservation = useCancelReservation()
  const { showToast } = useToast()
  const [filter, setFilter] = useState<'upcoming' | 'completed'>('upcoming')
  const [cancelling, setCancelling] = useState<Booking | null>(null)

  const upcoming = bookings
    .filter((booking) => booking.status === 'upcoming')
    .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate) || a.startTime.localeCompare(b.startTime))
  const completed = bookings
    .filter((booking) => booking.status === 'completed')
    .sort((a, b) => b.bookingDate.localeCompare(a.bookingDate))
  const visible = filter === 'upcoming' ? upcoming : completed

  const confirmCancel = () => {
    if (!cancelling) return
    cancelReservation.mutate(cancelling.id, {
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
        eyebrow="Aktiviti anda"
        title="Tempahan saya"
        subtitle="Urus tempahan akan datang dan pastikan jadual anda kemas."
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          className={filter === 'upcoming' ? 'button-primary' : 'button-secondary'}
          type="button"
          onClick={() => setFilter('upcoming')}
        >
          Akan datang <span className="ml-1 opacity-70">{upcoming.length}</span>
        </button>
        <button
          className={filter === 'completed' ? 'button-primary' : 'button-secondary'}
          type="button"
          onClick={() => setFilter('completed')}
        >
          Selesai
        </button>
      </div>
      <div className="grid gap-3">
        {visible.length ? (
          visible.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onManage={setCancelling} />
          ))
        ) : (
          <EmptyState
            title={filter === 'completed' ? 'Tiada tempahan selesai' : 'Kalendar anda kosong'}
            text="Pilih venue dan tarikh untuk membuat tempahan seterusnya."
            actionLabel="Tempah ruang"
            actionHref="/reserve"
          />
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
              {formatLongDate(cancelling.bookingDate)} · {timeRange(cancelling.startTime, cancelling.endTime)}
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-600">Membatalkan awal membantu pasukan lain menggunakan ruang ini.</p>
        </Modal>
      ) : null}
    </>
  )
}