'use client'

import { useEffect, useState } from 'react'
import { useDayLane, useVenues } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { formatLongDate, fromMinutes, todayMYT, toMinutes } from '@/lib/utils'

export default function SchedulePage() {
  const { data: venues = [] } = useVenues()
  const [venueId, setVenueId] = useState('')
  const [date, setDate] = useState(todayMYT())

  useEffect(() => {
    if (!venueId && venues.length > 0) {
      setVenueId(venues[0].id)
    }
  }, [venues, venueId])

  const { data: segments = [] } = useDayLane(venueId, date)
  const venue = venues.find((item) => item.id === venueId)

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
            <Icon name="fa-circle" /> Free window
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
              {segment.reason} · {segment.durationMin} minutes
            </span>
          </div>
          {segment.isMine ? (
            <Badge label="Your booking" tone="success" icon="fa-user-check" />
          ) : (
            <Badge label="Booked" tone="danger" icon="fa-lock" />
          )}
        </div>
      )
    )
  ) : (
    <EmptyState title="No schedule for this day" text="Choose another date or venue to see bookings." />
  )

  return (
    <>
      <PageIntro
        eyebrow="Campus schedule"
        title="Check availability"
        subtitle="A day lane of booked blocks and free windows, so you can see exactly what fits before you book."
      />
      <div className="filter-bar mb-7">
        <div className="filter-field">
          <label className="form-label" htmlFor="schedule-venue">
            Venue
          </label>
          <select
            className="form-control"
            id="schedule-venue"
            value={venueId}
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
            Date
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
            label={venue?.active ? 'Venue active' : 'Venue unavailable'}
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
              {formatLongDate(date)} · {venue?.capacity ?? 0} seats · {bookedCount} booking
              {bookedCount === 1 ? '' : 's'} · {Math.round((freeMinutes / 60) * 10) / 10}h free
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge label="Free window" tone="muted" icon="fa-circle" />
            <Badge label="Booked" tone="danger" icon="fa-lock" />
            <Badge label="Your booking" tone="success" icon="fa-user-check" />
          </div>
        </div>
        <div className="day-lane">{lane}</div>
      </section>
    </>
  )
}