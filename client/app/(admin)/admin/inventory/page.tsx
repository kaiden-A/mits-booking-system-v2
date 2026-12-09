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
        eyebrow="Tempahan"
        title="Tempahan Pukal"
        subtitle="Tempah slot bagi sesuatu ruang merentas beberapa hari untuk acara, peperiksaan atau aktiviti kampus."
      />
      <div className="card p-5 sm:p-7">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Ketersediaan Ruang</p>
            <h2 className="mt-1">Pilih Ruang untuk Tempahan Pukal</h2>
          </div>
          <span className="text-xs font-bold text-slate-500">{venues.length} ruang aktif</span>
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
                      {venue.location} · kapasiti {venue.capacity} orang
                    </p>
                  </div>
                </div>
                <button className="button-secondary" type="button" onClick={() => setMassVenueId(venue.id)}>
                  <Icon name="fa-calendar-plus" /> Pilih Tarikh
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Tiada Ruang Aktif" text="Aktifkan ruang terlebih dahulu sebelum membuat tempahan pukal." />
        )}
      </div>
      {massVenueId ? (
        <MassBookingModal venueId={massVenueId} onClose={() => setMassVenueId(null)} />
      ) : null}
    </>
  )
}