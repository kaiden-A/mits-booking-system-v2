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
        eyebrow="Pentadbiran Sistem"
        title="Ringkasan Pentadbiran"
        subtitle="Ringkasan tempahan, ruang aktif dan aktiviti operasi harian."
        action={
          <button className="button-primary" type="button" onClick={() => setMassOpen(true)}>
            <Icon name="fa-calendar-plus" /> Cipta Tempahan
          </button>
        }
      />
      <div className="stat-grid mb-7">
        <StatCard icon="fa-calendar-check" value={data?.totalBookings ?? 0} label="Jumlah Tempahan" />
        <StatCard icon="fa-building" value={data?.activeVenues ?? 0} label="Ruang Aktif" />
        <StatCard icon="fa-signal" value={data?.todayCount ?? 0} label="Tempahan Hari Ini" />
      </div>
      <div className="grid gap-7 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="card p-5 sm:p-7">
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                Hari ini · {formatDate(data?.todayBookings[0]?.bookingDate ?? '', { day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
              <h2 className="mt-1">Aktiviti Tempahan Hari Ini</h2>
            </div>
            <Badge label={`${data?.todayCount ?? 0} tempahan`} tone="gold" icon="fa-signal" />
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
                  <Badge label="Disahkan" tone="success" icon="fa-circle-check" />
                </div>
              ))
            ) : (
              <EmptyState title="Tiada Tempahan Hari Ini" text="Tiada tempahan direkodkan untuk hari ini." />
            )}
          </div>
          <Link className="text-link mt-5 inline-flex" href="/admin/bookings">
            Lihat Semua Tempahan <Icon name="fa-arrow-right" />
          </Link>
        </section>
        <aside className="grid gap-4">
          <div className="card p-5">
            <div className="section-heading mb-4">
              <h2>Status Ruang</h2>
              <Link className="text-link" href="/admin/venues">
                Urus
              </Link>
            </div>
            <div className="grid gap-3">
              {venues.map((venue) => (
                <div key={venue.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-forest-950">{venue.name}</p>
                    <p className="text-[10px] text-slate-500">{venue.capacity} orang</p>
                  </div>
                  <Badge
                    label={venue.active ? 'Aktif' : 'Tidak Aktif'}
                    tone={venue.active ? 'success' : 'danger'}
                    icon={venue.active ? 'fa-circle-check' : 'fa-pause'}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="hero-card !rounded-xl !p-5">
            <p className="hero-eyebrow">Tindakan Pantas</p>
            <h2 className="!mt-2 !text-lg">Tempahan Pukal</h2>
            <p className="!mb-4 !text-xs">
              Tempah slot bagi sesuatu ruang merentas beberapa hari untuk acara, peperiksaan atau aktiviti kampus.
            </p>
            <button className="button-primary" type="button" onClick={() => setMassOpen(true)}>
              <Icon name="fa-calendar-plus" /> Tempahan Pukal
            </button>
          </div>
        </aside>
      </div>
      {massOpen ? <MassBookingModal onClose={() => setMassOpen(false)} /> : null}
    </>
  )
}