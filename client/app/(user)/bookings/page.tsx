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
        showToast('Booking cancelled', 'The time is available for another team.')
      },
      onError: (error) => {
        setCancelling(null)
        showToast('Could not cancel', error.message, 'error')
      },
    })
  }

  return (
    <>
      <PageIntro
        eyebrow="Your activity"
        title="My bookings"
        subtitle="Manage upcoming reservations and keep your schedule clean."
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <button
          className={filter === 'upcoming' ? 'button-primary' : 'button-secondary'}
          type="button"
          onClick={() => setFilter('upcoming')}
        >
          Upcoming <span className="ml-1 opacity-70">{upcoming.length}</span>
        </button>
        <button
          className={filter === 'completed' ? 'button-primary' : 'button-secondary'}
          type="button"
          onClick={() => setFilter('completed')}
        >
          Completed
        </button>
      </div>
      <div className="grid gap-3">
        {visible.length ? (
          visible.map((booking) => (
            <BookingCard key={booking.id} booking={booking} onManage={setCancelling} />
          ))
        ) : (
          <EmptyState
            title={filter === 'completed' ? 'No completed bookings' : 'Your calendar is open'}
            text="Choose a venue and date to create your next reservation."
            actionLabel="Reserve a space"
            actionHref="/reserve"
          />
        )}
      </div>
      {cancelling ? (
        <Modal
          title="Cancel this booking?"
          subtitle="This action cannot be undone."
          onClose={() => setCancelling(null)}
          footer={
            <>
              <button className="button-secondary" type="button" onClick={() => setCancelling(null)}>
                Keep booking
              </button>
              <button className="button-danger" type="button" onClick={confirmCancel}>
                <Icon name="fa-trash-can" /> Cancel booking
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
          <p className="mt-4 text-sm text-slate-600">Cancelling early helps another team use the space.</p>
        </Modal>
      ) : null}
    </>
  )
}