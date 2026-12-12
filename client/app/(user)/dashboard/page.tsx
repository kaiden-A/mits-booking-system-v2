'use client'

import Link from 'next/link'
import { useCampusToday, useMyBookings, useVenues } from '@/lib/api'
import { Badge, BookingCard, EmptyState, Icon, PageIntro, StatCard } from '@/components/ui'
import { InstallAppCard } from '@/components/pwa-install'
import { timeRange } from '@/lib/utils'

export default function DashboardPage() {
  const { data: bookings = [] } = useMyBookings()
  const { data: venues = [] } = useVenues()
  const { data: campus } = useCampusToday()

  const upcoming = bookings
    .filter((booking) => booking.status === 'upcoming')
    .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate) || a.startTime.localeCompare(b.startTime))
  const visibleBookings = upcoming.slice(0, 3)
  const activeVenues = venues.filter((venue) => venue.active)
  const nextBooking = upcoming[0]

  return (
    <>
      <PageIntro
        eyebrow="Ringkasan"
        title="Selamat Datang"
        subtitle="Semak tempahan akan datang, ketersediaan ruang dan buat tempahan baharu."
      />
      <InstallAppCard />
      <section className="hero-card mb-6">
        <div className="relative z-10 grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="hero-eyebrow">Tempahan Baharu</p>
            <h2>Cari Ruang untuk Tempahan Anda</h2>
            <p>Pilih ruang, tempoh dan masa mula. Hanya slot yang tersedia akan dipaparkan.</p>
            <Link className="button-primary" href="/reserve">
              <Icon name="fa-calendar-plus" /> Tempah Ruang
            </Link>
          </div>
          <div className="hidden min-w-48 rounded-xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm sm:block">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-forest-100/60">
              Tempahan Seterusnya
            </p>
            <p className="mt-3 font-mono text-xl text-gold-500">
              {nextBooking ? timeRange(nextBooking.startTime, nextBooking.endTime) : '—'}
            </p>
            <p className="mt-1 text-xs text-forest-100/70">
              {nextBooking ? nextBooking.venueName : 'Tiada tempahan akan datang'}
            </p>
          </div>
        </div>
      </section>
      <div className="stat-grid mb-8">
        <StatCard icon="fa-calendar-check" value={upcoming.length} label="Tempahan Akan Datang" />
        <StatCard icon="fa-building" value={activeVenues.length} label="Ruang Aktif" />
        <StatCard icon="fa-signal" value={campus?.bookings ?? 0} label="Tempahan Hari Ini" />
      </div>
      <div className="grid gap-7 xl:grid-cols-[1.35fr_0.65fr]">
        <section>
          <div className="section-heading">
            <h2>Tempahan Akan Datang</h2>
            <Link href="/bookings">
              Lihat Semua <Icon name="fa-arrow-right" />
            </Link>
          </div>
          <div className="grid gap-3">
            {visibleBookings.length ? (
              visibleBookings.map((booking) => <BookingCard key={booking.id} booking={booking} />)
            ) : (
              <EmptyState
                title="Tiada Tempahan Akan Datang"
                text="Tempahan akan datang akan dipaparkan di sini."
                actionLabel="Tempah Ruang"
                actionHref="/reserve"
              />
            )}
          </div>
        </section>
        <aside className="grid gap-4">
          <div className="card p-5">
            <div className="section-heading mb-4">
              <h2>Ringkasan Hari Ini</h2>
              <Badge label="Terkini" tone="success" icon="fa-signal" />
            </div>
            <div className="flex items-end justify-between">
              <div>
                <strong className="block text-3xl tracking-[-0.07em] text-forest-950">
                  {campus?.bookings ?? 0}
                </strong>
                <span className="text-xs font-bold text-slate-500">tempahan hari ini</span>
              </div>
              <div className="h-16 w-16 rounded-full border-[7px] border-gold-200 border-t-forest-700" />
            </div>
            <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
              Ringkasan jadual kampus yang dikemas kini secara automatik.
            </p>
          </div>
          <div className="card border-l-4 border-l-gold-500 p-5">
            <p className="eyebrow">Notis</p>
            <h2 className="mt-2 text-sm font-extrabold text-forest-950">Peringatan Tempahan</h2>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Sila batalkan tempahan yang tidak digunakan supaya ruang dapat digunakan oleh pengguna lain.
            </p>
            <Link className="text-link mt-3 inline-flex" href="/schedule">
              Lihat Jadual <Icon name="fa-arrow-right" />
            </Link>
          </div>
        </aside>
      </div>
    </>
  )
}