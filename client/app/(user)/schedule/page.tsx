'use client'

import { useState } from 'react'
import { useDayLane, useVenues } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { formatLongDate, todayMYT, toMinutes } from '@/lib/utils'

export default function SchedulePage() {
  const { data: venues = [] } = useVenues()
  const [venueId, setVenueId] = useState('')
  const [date, setDate] = useState(todayMYT())

  const effectiveVenueId = venueId || venues[0]?.id || ''
  const { data: segments = [] } = useDayLane(effectiveVenueId, date, !!effectiveVenueId)
  const venue = venues.find((item) => item.id === effectiveVenueId)

  const bookedCount = segments.filter((segment) => segment.type === 'booked').length
  const freeMinutes = segments
    .filter((segment) => segment.type === 'free')
    .reduce((sum, segment) => sum + (toMinutes(segment.end) - toMinutes(segment.start)), 0)

  const lane = segments.length ? (
    segments.map((segment, index) =>
      segment.type === 'free' ? (
        <div key={index} className="day-row free">
          <span className="range">
            {segment.start}–{segment.end}
          </span>
          <span className="day-row-status">
            <Icon name="fa-circle" /> Tersedia
          </span>
        </div>
      ) : (
        <div key={index} className="day-row booked">
          <div className="min-w-0">
            <span className="range">
              {segment.start}–{segment.end}
            </span>
            <strong className="day-row-title">{segment.userName}</strong>
            <span className="day-row-meta">
              {segment.reason} · {segment.durationMin} minit
            </span>
          </div>
          {segment.isMine ? (
            <Badge label="Tempahan Anda" tone="success" icon="fa-user-check" />
          ) : (
            <Badge label="Ditempah" tone="danger" icon="fa-lock" />
          )}
        </div>
      )
    )
  ) : (
    <EmptyState title="Tiada Tempahan untuk Tarikh Ini" text="Pilih tarikh atau ruang lain untuk melihat jadual." />
  )

  return (
    <>
      <PageIntro
        eyebrow="Jadual Ruang"
        title="Ketersediaan Ruang"
        subtitle="Semak slot yang ditempah dan waktu tersedia bagi setiap ruang."
      />
      <div className="filter-bar mb-7">
        <div className="filter-field">
          <label className="form-label" htmlFor="schedule-venue">
            Ruang
          </label>
          <select
            className="form-control"
            id="schedule-venue"
            value={effectiveVenueId}
            onChange={(event) => setVenueId(event.target.value)}
          >
            {venues.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="filter-field">
          <label className="form-label" htmlFor="schedule-date">
            Tarikh
          </label>
          <input
            className="form-control"
            id="schedule-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="pb-0.5">
          <Badge
            label={venue?.active ? 'Ruang Aktif' : 'Ruang Tidak Aktif'}
            tone={venue?.active ? 'success' : 'danger'}
            icon={venue?.active ? 'fa-circle-check' : 'fa-ban'}
          />
        </div>
      </div>
      <section className="card p-5 sm:p-7">
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{venue?.location ?? ''}</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-[-0.05em] text-forest-950">{venue?.name ?? ''}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {formatLongDate(date)} · kapasiti {venue?.capacity ?? 0} orang · {bookedCount} tempahan · {Math.round((freeMinutes / 60) * 10) / 10} jam tersedia
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge label="Tersedia" tone="muted" icon="fa-circle" />
            <Badge label="Ditempah" tone="danger" icon="fa-lock" />
            <Badge label="Tempahan Anda" tone="success" icon="fa-user-check" />
          </div>
        </div>
        <div className="day-lane">{lane}</div>
      </section>
    </>
  )
}