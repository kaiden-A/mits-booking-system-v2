'use client'

import { useState } from 'react'
import { useVenues } from '@/lib/api'
import { EmptyState, Icon, PageIntro } from '@/components/ui'
import { MassBookingModal } from '@/components/mass-booking-modal'

export default function AdminInventoryPage() {
  const { data: venues = [] } = useVenues(true)
  const [massVenueId, setMassVenueId] = useState<string | null>(null)

  return (
    <>
      <PageIntro
        eyebrow="Planning"
        title="Bulk booking"
        subtitle="Reserve a full date range for events, exams, or campus-wide activities."
      />
      <div className="card p-5 sm:p-7">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Venue readiness</p>
            <h2 className="mt-1">Choose a space to plan around</h2>
          </div>
          <span className="text-xs font-bold text-slate-500">{venues.length} active venues</span>
        </div>
        {venues.length ? (
          <div className="grid gap-3">
            {venues.map((venue) => (
              <div
                key={venue.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-100 p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-forest-50 text-forest-700">
                    <Icon name="fa-building" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-forest-950">{venue.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {venue.location} · {venue.capacity} seats
                    </p>
                  </div>
                </div>
                <button className="button-secondary" type="button" onClick={() => setMassVenueId(venue.id)}>
                  <Icon name="fa-calendar-plus" /> Plan dates
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No active venues" text="Activate a venue first so it can receive bulk bookings." />
        )}
      </div>
      {massVenueId ? (
        <MassBookingModal venueId={massVenueId} onClose={() => setMassVenueId(null)} />
      ) : null}
    </>
  )
}