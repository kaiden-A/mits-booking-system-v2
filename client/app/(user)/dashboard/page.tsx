'use client'

import Link from 'next/link'
import { useCampusToday, useKeys, useMyBookings, useTakeKey, useReturnKey, useVenues } from '@/lib/api'
import { Badge, BookingCard, EmptyState, Icon, PageIntro, StatCard } from '@/components/ui'
import { useToast } from '@/components/toast'
import { formatDate, timeRange } from '@/lib/utils'

export default function DashboardPage() {
  const { data: bookings = [] } = useMyBookings()
  const { data: venues = [] } = useVenues()
  const { data: keys = [] } = useKeys()
  const { data: campus } = useCampusToday()
  const { showToast } = useToast()
  const takeKey = useTakeKey()
  const returnKey = useReturnKey()

  const upcoming = bookings
    .filter((booking) => booking.status === 'upcoming')
    .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate) || a.startTime.localeCompare(b.startTime))
  const visibleBookings = upcoming.slice(0, 3)
  const activeVenues = venues.filter((venue) => venue.active)
  const keysAvailable = keys.filter((key) => key.status === 'available').length
  const nextBooking = upcoming[0]

  const handleKeyToggle = (venueId: string, currentStatus: string, holder: string | null) => {
    if (currentStatus === 'available') {
      takeKey.mutate(venueId, {
        onSuccess: () => showToast('Key checked out', 'The key is now assigned to you.'),
        onError: (error) => showToast('Key is in use', error.message, 'error'),
      })
    } else if (holder) {
      returnKey.mutate(venueId, {
        onSuccess: () => showToast('Key returned', 'The key is available again.'),
        onError: (error) => showToast('Cannot return key', error.message, 'error'),
      })
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Your workspace at a glance"
        title="Good morning"
        subtitle="See your next booking, check what is free, and make a new reservation without digging through menus."
      />
      <section className="hero-card mb-6">
        <div className="relative z-10 grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="hero-eyebrow">Ready when you are</p>
            <h2>Find a space for your next session.</h2>
            <p>Choose a venue, a duration, and a start time. We will show only the blocks that genuinely fit.</p>
            <Link className="button-primary" href="/reserve">
              <Icon name="fa-calendar-plus" /> Reserve a space
            </Link>
          </div>
          <div className="hidden min-w-48 rounded-xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm sm:block">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-200/60">
              Next on your calendar
            </p>
            <p className="mt-3 font-mono text-xl text-gold-500">
              {nextBooking ? timeRange(nextBooking.startTime, nextBooking.endTime) : '—'}
            </p>
            <p className="mt-1 text-xs text-emerald-100/70">
              {nextBooking ? nextBooking.venueName : 'No upcoming bookings'}
            </p>
          </div>
        </div>
      </section>
      <div className="stat-grid mb-8">
        <StatCard icon="fa-calendar-check" value={upcoming.length} label="Upcoming bookings" />
        <StatCard icon="fa-building" value={activeVenues.length} label="Active spaces" />
        <StatCard icon="fa-key" value={keysAvailable} label="Keys available" />
      </div>
      <div className="grid gap-7 xl:grid-cols-[1.35fr_0.65fr]">
        <section>
          <div className="section-heading">
            <h2>Coming up</h2>
            <Link href="/bookings">
              View all <Icon name="fa-arrow-right" />
            </Link>
          </div>
          <div className="grid gap-3">
            {visibleBookings.length ? (
              visibleBookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)
            ) : (
              <EmptyState
                title="Nothing booked yet"
                text="Your next reservation will appear here."
                actionLabel="Reserve a space"
                actionHref="/reserve"
              />
            )}
          </div>
        </section>
        <aside className="grid gap-4">
          <div className="card p-5">
            <div className="section-heading mb-4">
              <h2>Today at MITS</h2>
              <Badge label="Live" tone="success" icon="fa-signal" />
            </div>
            <div className="flex items-end justify-between">
              <div>
                <strong className="block text-3xl tracking-[-0.07em] text-forest-950">
                  {campus?.bookings ?? 0}
                </strong>
                <span className="text-xs font-bold text-slate-500">active bookings today</span>
              </div>
              <div className="h-16 w-16 rounded-full border-[7px] border-gold-200 border-t-forest-700" />
            </div>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              A quick view of the campus schedule, updated as bookings change.
            </p>
          </div>
          <div className="card border-l-4 border-l-gold-500 p-5">
            <p className="eyebrow">Notice</p>
            <h2 className="mt-2 text-sm font-extrabold text-forest-950">Booking window reminder</h2>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Please cancel unused rooms early so other teams can plan around them.
            </p>
            <Link className="text-link mt-3 inline-flex" href="/schedule">
              Check schedule <Icon name="fa-arrow-right" />
            </Link>
          </div>
          <div className="card p-5">
            <div className="section-heading mb-4">
              <h2>Key access</h2>
              <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">Physical keys</span>
            </div>
            <div className="grid gap-2">
              {keys.slice(0, 3).map((key) => {
                const mine = key.status === 'checked_out' && key.holder !== null
                const taken = key.status === 'checked_out'
                return (
                  <div key={key.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-forest-950">{key.venueName}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {taken ? `With ${key.holder ?? 'a colleague'}` : 'Ready at the office'}
                      </p>
                    </div>
                    {taken && !mine ? (
                      <Badge label="In use" tone="gold" icon="fa-lock" />
                    ) : (
                      <button
                        className={`button-${mine ? 'secondary' : 'primary'} !min-h-8 !px-2.5 !text-[10px]`}
                        type="button"
                        onClick={() => handleKeyToggle(key.venueId, key.status, key.holder)}
                      >
                        <Icon name={mine ? 'fa-arrow-right-from-bracket' : 'fa-key'} />
                        {mine ? 'Return' : 'Take key'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}