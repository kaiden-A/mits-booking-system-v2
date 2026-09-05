'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAvailability, useCreateReservations, useVenues } from '@/lib/api'
import { EmptyState, Icon, PageIntro, SlotButton } from '@/components/ui'
import { useToast } from '@/components/toast'
import { addMinutes, durationOptions, formatLongDate, timeRange, todayMYT, toMinutes } from '@/lib/utils'

const initialDate = todayMYT()

export default function ReservePage() {
  const router = useRouter()
  const { data: venues = [] } = useVenues(true)
  const [venueId, setVenueId] = useState('')
  const [date, setDate] = useState(initialDate)
  const [duration, setDuration] = useState(60)
  const [selected, setSelected] = useState<string[]>([])
  const [reason, setReason] = useState('')
  const createReservations = useCreateReservations()
  const { showToast } = useToast()

  useEffect(() => {
    if (!venueId && venues.length > 0) {
      setVenueId(venues[0].id)
    }
  }, [venues, venueId])

  const { data: slots = [], isLoading } = useAvailability(venueId, date, duration)
  const venue = venues.find((item) => item.id === venueId)

  const available = slots.filter((slot) => slot.status === 'available')

  const groups = useMemo(() => {
    const morning = available.filter((slot) => toMinutes(slot.start) < 720)
    const afternoon = available.filter((slot) => toMinutes(slot.start) >= 720 && toMinutes(slot.start) < 1080)
    const evening = available.filter((slot) => toMinutes(slot.start) >= 1080)
    return [
      ['Morning', morning],
      ['Afternoon', afternoon],
      ['Evening', evening],
    ] as const
  }, [available])

  const toggleSlot = (start: string) => {
    setSelected((items) => (items.includes(start) ? items.filter((item) => item !== start) : [...items, start].sort()))
  }

  const selectAll = () => {
    setSelected(available.map((slot) => slot.start))
  }

  const handleSubmit = () => {
    if (!reason.trim()) {
      showToast('Add a reason', 'Tell your team what this space is needed for.', 'error')
      return
    }
    if (selected.length === 0) {
      showToast('Choose a start time', 'Pick at least one block to continue.', 'error')
      return
    }
    createReservations.mutate(
      {
        venueId,
        date,
        startTimes: selected,
        durationMin: duration,
        reason: reason.trim(),
      },
      {
        onSuccess: (result) => {
          if (result.conflicts.length > 0) {
            const blocked = result.conflicts
              .map((conflict) => timeRange(conflict.start, conflict.end))
              .join(', ')
            showToast(
              'Time just became unavailable',
              `${blocked} is already booked. Choose another start time.`,
              'error'
            )
            const conflictingStarts = new Set(result.conflicts.map((conflict) => conflict.start))
            setSelected((items) => items.filter((item) => !conflictingStarts.has(item)))
            return
          }
          const count = result.created.length
          showToast('Booking confirmed', `${count} block${count === 1 ? '' : 's'} added to your calendar.`)
          router.push('/bookings')
        },
        onError: (error) => {
          showToast('Booking failed', error.message, 'error')
        },
      }
    )
  }

  let gridMarkup: React.ReactNode
  if (!venue?.active) {
    gridMarkup = <EmptyState title="Venue is paused" text={`${venue?.name ?? 'This venue'} is not accepting bookings right now. Ask the school technician if you expected it to be available.`} />
  } else if (date < initialDate) {
    gridMarkup = <EmptyState title="Pick a future date" text="Availability only covers today and upcoming days." />
  } else if (!available.length && !isLoading) {
    gridMarkup = (
      <EmptyState
        title="Nothing fits this duration"
        text={`No ${duration}-minute block fits around existing bookings on ${formatLongDate(date)}. Try a shorter duration or another day.`}
      />
    )
  } else {
    gridMarkup = (
      <>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Start times</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">Blocks that fit</h2>
            <p className="mt-1 text-xs text-slate-500">
              {venue?.name ?? 'Select a venue'} · {formatLongDate(date)} · {duration} minutes
            </p>
          </div>
          <button className="button-secondary" type="button" onClick={selectAll} disabled={available.length === 0}>
            <Icon name="fa-check-double" /> Select all available
          </button>
        </div>
        {groups.map(([label, rows]) => (
          <div key={label} className="mb-5 last:mb-0">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.1em] text-forest-800">{label}</h3>
              <span className="text-[10px] font-bold text-slate-400">
                {rows.length} start{rows.length === 1 ? '' : 's'} available
              </span>
            </div>
            <div className="availability-grid">
              {rows.map((slot) => (
                <SlotButton
                  key={slot.start}
                  start={slot.start}
                  end={slot.end}
                  status={slot.status}
                  selected={selected.includes(slot.start)}
                  owner={slot.owner}
                  onSelect={toggleSlot}
                />
              ))}
            </div>
          </div>
        ))}
      </>
    )
  }

  return (
    <>
      <PageIntro
        eyebrow="New booking"
        title="Reserve a space"
        subtitle="Start with the venue and date, then choose how long your session runs. Only start times that fit are shown."
      />
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,0.55fr)]">
        <section className="card p-5 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-[1.2fr_0.8fr]">
            <div>
              <label className="form-label" htmlFor="reserve-venue">
                Venue
              </label>
              <select
                className="form-control"
                id="reserve-venue"
                value={venueId}
                onChange={(event) => {
                  setVenueId(event.target.value)
                  setSelected([])
                }}
              >
                <option value="">Choose a venue</option>
                {venues.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.capacity} seats
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-slate-500">{venue?.location || 'Select a venue to see its location'}</p>
            </div>
            <div>
              <label className="form-label" htmlFor="reserve-date">
                Date
              </label>
              <input
                className="form-control"
                id="reserve-date"
                type="date"
                min={initialDate}
                value={date}
                onChange={(event) => {
                  setDate(event.target.value)
                  setSelected([])
                }}
              />
            </div>
          </div>
          <div className="my-7 border-t border-slate-100" />
          <div>
            <p className="eyebrow">Session length</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">How long is your session?</h2>
            <p className="mt-1 text-xs text-slate-500">
              Classes are not locked to 30 minutes — pick the length that actually fits your lesson.
            </p>
            <div className="duration-chips mt-4" role="group" aria-label="Booking duration">
              {durationOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`duration-chip ${duration === option.value ? 'active' : ''}`}
                  aria-pressed={duration === option.value}
                  onClick={() => {
                    setDuration(option.value)
                    setSelected([])
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="my-7 border-t border-slate-100" />
          {isLoading ? <p className="text-sm text-slate-500">Checking availability…</p> : gridMarkup}
        </section>
        <aside className="summary-card">
          <h3>Booking summary</h3>
          <div className="mt-2">
            <div className="summary-row">
              <span>Venue</span>
              <strong>{venue?.name ?? '—'}</strong>
            </div>
            <div className="summary-row">
              <span>Date</span>
              <strong>{formatLongDate(date)}</strong>
            </div>
            <div className="summary-row">
              <span>Duration</span>
              <strong>{duration} min</strong>
            </div>
            <div className="summary-row">
              <span>Blocks selected</span>
              <strong>{selected.length}</strong>
            </div>
          </div>
          {selected.length > 0 ? (
            <div className="summary-slots">
              {selected.map((start) => (
                <span key={start} className="summary-slot">
                  {timeRange(start, addMinutes(start, duration))}
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <label className="form-label" htmlFor="reserve-reason">
              Reason
            </label>
            <input
              className="form-control"
              id="reserve-reason"
              placeholder="Tell your team what this space is needed for"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <button
            className="button-primary mt-5 w-full"
            type="button"
            disabled={createReservations.isPending || selected.length === 0}
            onClick={handleSubmit}
          >
            <Icon name="fa-calendar-check" />
            {createReservations.isPending ? 'Confirming…' : `Confirm ${selected.length} block${selected.length === 1 ? '' : 's'}`}
          </button>
          <p className="mt-3 text-center text-[10px] leading-4 text-slate-400">
            Blocks that end after 23:30 are not offered. Conflicts are caught before you confirm.
          </p>
        </aside>
      </div>
    </>
  )
}