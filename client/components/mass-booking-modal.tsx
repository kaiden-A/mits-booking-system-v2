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
      showToast('Pilih Pengguna', 'Sila pilih pengguna bagi tempahan ini.', 'error')
      return
    }
    if (!reason.trim()) {
      showToast('Nyatakan Tujuan', 'Sila nyatakan tujuan tempahan ini.', 'error')
      return
    }
    if (endDate < startDate) {
      showToast('Semak Julat Tarikh', 'Tarikh tamat mesti selepas tarikh mula.', 'error')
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
            'Tempahan Pukal Dicipta',
            `${result.createdCount} slot ${duration} minit telah ditambah ke senarai tempahan${
              result.conflictCount ? `. ${result.conflictCount} konflik dikesan.` : '.'
            }`
          )
        },
        onError: (error) => {
          showToast('Tempahan Pukal Tidak Dapat Dicipta', error.message, 'error')
        },
      }
    )
  }

  return (
    <Modal
      title="Cipta Tempahan Pukal"
      subtitle="Tempah slot bagi sesuatu ruang merentas julat tarikh."
      onClose={onClose}
      footer={
        <>
          <button className="button-secondary" type="button" onClick={onClose}>
            Batal
          </button>
          <button
            className="button-primary"
            type="button"
            disabled={massBooking.isPending}
            onClick={handleSubmit}
          >
            <Icon name={massBooking.isPending ? 'fa-circle-notch' : 'fa-calendar-plus'} className={massBooking.isPending ? 'fa-spin' : ''} />{' '}
            {massBooking.isPending ? 'Mencipta…' : 'Cipta Tempahan'}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <div>
          <label className="form-label" htmlFor="mass-user">
            Pengguna
          </label>
          <select
            className="form-control"
            id="mass-user"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Pilih pengguna</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name} · {user.email}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="mass-venue">
            Ruang
          </label>
          <select
            className="form-control"
            id="mass-venue"
            value={selectedVenueId}
            onChange={(event) => setSelectedVenueId(event.target.value)}
          >
            <option value="">Pilih Ruang</option>
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="form-label" htmlFor="mass-duration">
            Tempoh Setiap Slot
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
              Tarikh Mula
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
              Tarikh Tamat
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
            Tujuan
          </label>
          <input
            className="form-control"
            id="mass-reason"
            placeholder="Contoh: Persediaan minggu peperiksaan"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          Tempahan sedia ada akan dikekalkan dan dilaporkan sebagai konflik. Slot yang tamat selepas 23:30 akan dilangkau.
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