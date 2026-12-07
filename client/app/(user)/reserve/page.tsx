'use client'

import { useMemo, useState } from 'react'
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

  const effectiveVenueId = venueId || venues[0]?.id || ''
  const { data: slots = [], isLoading } = useAvailability(effectiveVenueId, date, duration, !!effectiveVenueId)
  const venue = venues.find((item) => item.id === effectiveVenueId)

  const available = slots.filter((slot) => slot.status === 'available')

  const groups = useMemo(() => {
    const morning = available.filter((slot) => toMinutes(slot.start) < 720)
    const afternoon = available.filter((slot) => toMinutes(slot.start) >= 720 && toMinutes(slot.start) < 1080)
    const evening = available.filter((slot) => toMinutes(slot.start) >= 1080)
    return [
      ['Pagi', morning],
      ['Tengah hari', afternoon],
      ['Malam', evening],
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
      showToast('Tambah sebab', 'Beritahu pasukan anda tujuan ruang ini diperlukan.', 'error')
      return
    }
    if (selected.length === 0) {
      showToast('Pilih masa mula', 'Pilih sekurang-kurangnya satu blok untuk meneruskan.', 'error')
      return
    }
    createReservations.mutate(
      {
        venueId: effectiveVenueId,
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
              'Masa baru sahaja tidak tersedia',
              `${blocked} telah ditempah. Pilih masa mula lain.`,
              'error'
            )
            const conflictingStarts = new Set(result.conflicts.map((conflict) => conflict.start))
            setSelected((items) => items.filter((item) => !conflictingStarts.has(item)))
            return
          }
          const count = result.created.length
          showToast('Tempahan disahkan', `${count} blok ditambah ke kalendar anda.`)
          router.push('/bookings')
        },
        onError: (error) => {
          showToast('Tempahan gagal', error.message, 'error')
        },
      }
    )
  }

  let gridMarkup: React.ReactNode
  if (!venue?.active) {
    gridMarkup = <EmptyState title="Venue dijeda" text={`${venue?.name ?? 'Venue ini'} tidak menerima tempahan sekarang. Hubungi juruteknik sekolah jika anda menjangka ia tersedia.`} />
  } else if (date < initialDate) {
    gridMarkup = <EmptyState title="Pilih tarikh akan datang" text="Ketersediaan hanya meliputi hari ini dan hari akan datang." />
  } else if (!available.length && !isLoading) {
    gridMarkup = (
      <EmptyState
        title="Tiada blok yang sesuai untuk tempoh ini"
        text={`Tiada blok ${duration} minit yang sesuai dengan tempahan sedia ada pada ${formatLongDate(date)}. Cuba tempoh lebih pendek atau hari lain.`}
      />
    )
  } else {
    gridMarkup = (
      <>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Masa mula</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">Blok yang sesuai</h2>
            <p className="mt-1 text-xs text-slate-500">
              {venue?.name ?? 'Pilih venue'} · {formatLongDate(date)} · {duration} minit
            </p>
          </div>
          <button className="button-secondary" type="button" onClick={selectAll} disabled={available.length === 0}>
            <Icon name="fa-check-double" /> Pilih semua yang tersedia
          </button>
        </div>
        {groups.map(([label, rows]) => (
          <div key={label} className="mb-5 last:mb-0">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.1em] text-forest-800">{label}</h3>
              <span className="text-[10px] font-bold text-slate-400">
                {rows.length} masa mula tersedia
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
        eyebrow="Tempahan baharu"
        title="Tempah ruang"
        subtitle="Mulakan dengan venue dan tarikh, kemudian pilih tempoh sesi anda. Hanya masa mula yang sesuai dipaparkan."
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
                <option value="">Pilih venue</option>
                {venues.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.capacity} tempat duduk
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-slate-500">{venue?.location || 'Pilih venue untuk melihat lokasinya'}</p>
            </div>
            <div>
              <label className="form-label" htmlFor="reserve-date">
                Tarikh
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
            <p className="eyebrow">Tempoh sesi</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">Berapa lama sesi anda?</h2>
            <p className="mt-1 text-xs text-slate-500">
              Kelas tidak terhad kepada 30 minit — pilih tempoh yang benar-benar sesuai dengan pengajaran anda.
            </p>
            <div className="duration-chips mt-4" role="group" aria-label="Tempoh tempahan">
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
          {isLoading ? <p className="text-sm text-slate-500">Menyemak ketersediaan…</p> : gridMarkup}
        </section>
        <aside className="summary-card">
          <h3>Ringkasan tempahan</h3>
          <div className="mt-2">
            <div className="summary-row">
              <span>Venue</span>
              <strong>{venue?.name ?? '—'}</strong>
            </div>
            <div className="summary-row">
              <span>Tarikh</span>
              <strong>{formatLongDate(date)}</strong>
            </div>
            <div className="summary-row">
              <span>Tempoh</span>
              <strong>{duration} minit</strong>
            </div>
            <div className="summary-row">
              <span>Blok dipilih</span>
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
              Sebab
            </label>
            <input
              className="form-control"
              id="reserve-reason"
              placeholder="Beritahu pasukan anda tujuan ruang ini diperlukan"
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
            {createReservations.isPending ? 'Mengesahkan…' : `Sahkan ${selected.length} blok`}
          </button>
          <p className="mt-3 text-center text-[10px] leading-4 text-slate-400">
            Blok yang tamat selepas 23:30 tidak ditawarkan. Konflik dikesan sebelum anda mengesahkan.
          </p>
        </aside>
      </div>
    </>
  )
}