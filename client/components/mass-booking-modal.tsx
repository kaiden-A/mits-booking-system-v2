'use client'

import { useState } from 'react'
import { useAdminUsers, useMassBooking, useVenues, type Venue } from '@/lib/api'
import { Icon } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'
import { durationOptions, todayMYT } from '@/lib/utils'

export function MassBookingModal({
  venueId,
  onClose,
}: {
  venueId?: string
  onClose: () => void
}) {
  const { data: venues = [] } = useVenues(true)
  const { data: users = [] } = useAdminUsers()
  const massBooking = useMassBooking()
  const { showToast } = useToast()

  const [selectedVenueId, setSelectedVenueId] = useState(venueId ?? '')
  const [userId, setUserId] = useState('')
  const [duration, setDuration] = useState(60)
  const [startDate, setStartDate] = useState(todayMYT())
  const [endDate, setEndDate] = useState(todayMYT())
  const [reason, setReason] = useState('')

  const handleSubmit = () => {
    if (!userId) {
      showToast('Choose who to book for', 'Pick the person this booking belongs to.', 'error')
      return
    }
    if (!reason.trim()) {
      showToast('Add a reason', 'Tell the team what these blocks are for.', 'error')
      return
    }
    if (endDate < startDate) {
      showToast('Check the date range', 'The end date must be after the start date.', 'error')
      return
    }
    massBooking.mutate(
      {
        userId,
        venueId: selectedVenueId,
        dateBegin: startDate,
        dateEnd: endDate,
        durationMin: duration,
        reason: reason.trim(),
      },
      {
        onSuccess: (result) => {
          onClose()
          showToast(
            'Date range created',
            `${result.createdCount} ${duration}-minute blocks were added to the booking register${
              result.conflictCount ? `. ${result.conflictCount} conflicts kept as-is.` : '.'
            }`
          )
        },
        onError: (error) => {
          showToast('Could not create bookings', error.message, 'error')
        },
      }
    )
  }

  return (
    <Modal
      title="Create a recurring booking"
      subtitle="Reserve blocks in a venue across a date range."
      onClose={onClose}
      footer={
        <>
          <button className="button-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            className="button-primary"
            type="button"
            disabled={massBooking.isPending}
            onClick={handleSubmit}
          >
            <Icon name="fa-calendar-plus" /> Create bookings
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <div>
          <label className="form-label" htmlFor="mass-user">
            Book for
          </label>
          <select
            className="form-control"
            id="mass-user"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Choose a person</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} · {user.email}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="mass-venue">
            Venue
          </label>
          <select
            className="form-control"
            id="mass-venue"
            value={selectedVenueId}
            onChange={(event) => setSelectedVenueId(event.target.value)}
          >
            <option value="">Choose a venue</option>
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="mass-duration">
            Duration per block
          </label>
          <select
            className="form-control"
            id="mass-duration"
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value))}
          >
            {durationOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="form-label" htmlFor="mass-start">
              From
            </label>
            <input
              className="form-control"
              id="mass-start"
              type="date"
              min={todayMYT()}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>
          <div>
            <label className="form-label" htmlFor="mass-end">
              To
            </label>
            <input
              className="form-control"
              id="mass-end"
              type="date"
              min={startDate}
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="form-label" htmlFor="mass-reason">
            Reason
          </label>
          <input
            className="form-control"
            id="mass-reason"
            placeholder="e.g. Exam week preparation"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Existing bookings are kept and reported as conflicts. Blocks that would end after 23:30 are skipped.
        </p>
      </div>
    </Modal>
  )
}

export function useDefaultVenue(venues: Venue[], prefilled?: string): string {
  return prefilled && venues.some((venue) => venue.id === prefilled)
    ? prefilled
    : venues[0]?.id ?? ''
}