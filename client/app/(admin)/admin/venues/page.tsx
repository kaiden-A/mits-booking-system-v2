'use client'

import { useState } from 'react'
import { useCreateVenue, useToggleVenue, useVenues } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'

export default function AdminVenuesPage() {
  const { data: venues = [] } = useVenues()
  const toggleVenue = useToggleVenue()
  const createVenue = useCreateVenue()
  const { showToast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [capacity, setCapacity] = useState('')

  const handleToggle = (venueId: string, active: boolean) => {
    toggleVenue.mutate(
      { venueId, active: !active },
      {
        onSuccess: () =>
          showToast(!active ? 'Venue activated' : 'Venue paused', `The venue is now ${!active ? 'available for booking' : 'hidden from new bookings'}.`),
        onError: (error) => showToast('Could not update venue', error.message, 'error'),
      }
    )
  }

  const handleCreate = () => {
    if (!name.trim() || !location.trim() || !capacity || Number(capacity) < 1) {
      showToast('Check the details', 'Name, location, and a capacity of at least 1 are required.', 'error')
      return
    }
    createVenue.mutate(
      { name: name.trim(), location: location.trim(), capacity: Number(capacity) },
      {
        onSuccess: () => {
          setModalOpen(false)
          setName('')
          setLocation('')
          setCapacity('')
          showToast('Venue added', 'The venue is ready for bookings.')
        },
        onError: (error) => showToast('Could not add venue', error.message, 'error'),
      }
    )
  }

  return (
    <>
      <PageIntro
        eyebrow="Facilities"
        title="Venues"
        subtitle="Keep every space useful, discoverable, and honest about its current status."
        action={
          <button className="button-primary" type="button" onClick={() => setModalOpen(true)}>
            <Icon name="fa-plus" /> Add venue
          </button>
        }
      />
      {venues.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {venues.map((venue) => (
            <article key={venue.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest-50 text-forest-700">
                  <Icon name="fa-building" />
                </span>
                <Badge
                  label={venue.active ? 'Active' : 'Paused'}
                  tone={venue.active ? 'success' : 'danger'}
                  icon={venue.active ? 'fa-circle-check' : 'fa-pause'}
                />
              </div>
              <h2 className="mt-5 text-base font-extrabold tracking-[-0.04em] text-forest-950">{venue.name}</h2>
              <p className="mt-1 text-xs text-slate-500">{venue.location}</p>
              <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                <div>
                  <span className="form-label">Capacity</span>
                  <p className="text-sm font-extrabold text-forest-950">
                    {venue.capacity} <span className="text-xs font-medium text-slate-500">seats</span>
                  </p>
                </div>
                <div>
                  <span className="form-label">Key</span>
                  <p className="text-sm font-extrabold text-forest-950">
                    {venue.keyStatus === 'checked_out' ? 'In use' : 'Ready'}
                  </p>
                </div>
              </div>
              <button
                className={`button-${venue.active ? 'secondary' : 'primary'} mt-5 w-full`}
                type="button"
                disabled={toggleVenue.isPending}
                onClick={() => handleToggle(venue.id, venue.active)}
              >
                <Icon name={venue.active ? 'fa-pause' : 'fa-play'} /> {venue.active ? 'Pause venue' : 'Activate venue'}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="No venues yet" text="Add your first venue to start accepting bookings." />
      )}
      {modalOpen ? (
        <Modal
          title="Add a venue"
          subtitle="Give people enough information to choose the right space."
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button className="button-secondary" type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button className="button-primary" type="button" disabled={createVenue.isPending} onClick={handleCreate}>
                <Icon name="fa-plus" /> Add venue
              </button>
            </>
          }
        >
          <div className="grid gap-4">
            <div>
              <label className="form-label" htmlFor="venue-name">
                Venue name
              </label>
              <input
                className="form-control"
                id="venue-name"
                placeholder="e.g. Library Discussion Room"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="venue-location">
                Location
              </label>
              <input
                className="form-control"
                id="venue-location"
                placeholder="Block · Level"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="venue-capacity">
                Capacity
              </label>
              <input
                className="form-control"
                id="venue-capacity"
                type="number"
                min={1}
                placeholder="24"
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  )
}