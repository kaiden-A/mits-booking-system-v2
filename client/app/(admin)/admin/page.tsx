'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAdminOverview } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro, StatCard } from '@/components/ui'
import { MassBookingModal } from '@/components/mass-booking-modal'
import { formatDate, timeRange } from '@/lib/utils'

export default function AdminOverviewPage() {
  const { data } = useAdminOverview()
  const [massOpen, setMassOpen] = useState(false)

  const todayBookings = data?.todayBookings ?? []
  const venues = data?.venues ?? []

  return (
    <>
      <PageIntro
        eyebrow="Admin workspace"
        title="Keep the campus moving"
        subtitle="A focused view of capacity, bookings, and the small operational details that keep every room ready."
        action={
          <button className="button-primary" type="button" onClick={() => setMassOpen(true)}>
            <Icon name="fa-calendar-plus" /> Create booking
          </button>
        }
      />
      <div className="stat-grid mb-7">
        <StatCard icon="fa-calendar-check" value={data?.totalBookings ?? 0} label="Active bookings" />
        <StatCard icon="fa-building" value={data?.activeVenues ?? 0} label="Active venues" />
        <StatCard icon="fa-key" value={data?.keysAvailable ?? 0} label="Keys available" />
      </div>
      <div className="grid gap-7 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="card p-5 sm:p-7">
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                Today · {formatDate(data?.todayBookings[0]?.bookingDate ?? '', { day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
              <h2 className="mt-1">Live booking activity</h2>
            </div>
            <Badge label={`${data?.todayCount ?? 0} bookings`} tone="gold" icon="fa-signal" />
          </div>
          <div className="grid gap-3">
            {todayBookings.length ? (
              todayBookings.slice(0, 5).map((booking) => (
                <div key={booking.id} className="key-row">
                  <div>
                    <h3>{booking.venueName}</h3>
                    <p>
                      {timeRange(booking.startTime, booking.endTime)} · {booking.userName}
                    </p>
                  </div>
                  <Badge label="Confirmed" tone="success" icon="fa-circle-check" />
                </div>
              ))
            ) : (
              <EmptyState title="No bookings today" text="The campus schedule is clear for today." />
            )}
          </div>
          <Link className="text-link mt-5 inline-flex" href="/admin/bookings">
            Open booking register <Icon name="fa-arrow-right" />
          </Link>
        </section>
        <aside className="grid gap-4">
          <div className="card p-5">
            <div className="section-heading mb-4">
              <h2>Venue health</h2>
              <Link className="text-link" href="/admin/venues">
                Manage
              </Link>
            </div>
            <div className="grid gap-3">
              {venues.map((venue) => (
                <div key={venue.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-forest-950">{venue.name}</p>
                    <p className="text-[10px] text-slate-500">{venue.capacity} seats</p>
                  </div>
                  <Badge
                    label={venue.active ? 'Active' : 'Paused'}
                    tone={venue.active ? 'success' : 'danger'}
                    icon={venue.active ? 'fa-circle-check' : 'fa-pause'}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="hero-card !rounded-xl !p-5">
            <p className="hero-eyebrow">Quick access</p>
            <h2 className="!mt-2 !text-lg">Plan a full date range</h2>
            <p className="!mb-4 !text-xs">
              Reserve an entire venue across multiple days for events, exams, or campus-wide activities.
            </p>
            <button className="button-primary" type="button" onClick={() => setMassOpen(true)}>
              <Icon name="fa-calendar-plus" /> Bulk booking
            </button>
          </div>
        </aside>
      </div>
      {massOpen ? <MassBookingModal onClose={() => setMassOpen(false)} /> : null}
    </>
  )
}