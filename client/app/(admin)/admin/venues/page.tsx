'use client'

import { useState } from 'react'
import { useCreateVenue, useToggleVenue, useVenues } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'

export default function AdminVenuesPage() {
  const { data: venues = [] } = useVenues()
  const toggleVenue = useToggleVenue()
  const createVenue = useCreateVenue()
  const { showToast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [capacity, setCapacity] = useState('')

  const handleToggle = (venueId: string, active: boolean) => {
    toggleVenue.mutate(
      { venueId, active: !active },
      {
        onSuccess: () =>
          showToast(!active ? 'Ruang Diaktifkan' : 'Ruang Dinyahaktifkan', `Ruang kini ${!active ? 'tersedia untuk tempahan' : 'tidak tersedia untuk tempahan baharu'}.`),
        onError: (error) => showToast('Ruang Tidak Dapat Dikemas Kini', error.message, 'error'),
      }
    )
  }

  const isToggling = (venueId: string) =>
    toggleVenue.isPending && toggleVenue.variables?.venueId === venueId

  const handleCreate = () => {
    if (!name.trim() || !location.trim() || !capacity || Number(capacity) < 1) {
      showToast('Semak Butiran', 'Sila lengkapkan maklumat ruang. Kapasiti mestilah sekurang-kurangnya 1 orang.', 'error')
      return
    }
    createVenue.mutate(
      { name: name.trim(), location: location.trim(), capacity: Number(capacity) },
      {
        onSuccess: () => {
          setModalOpen(false)
          setName('')
          setLocation('')
          setCapacity('')
          showToast('Ruang Ditambah', 'Ruang kini tersedia untuk tempahan.')
        },
        onError: (error) => showToast('Ruang Tidak Dapat Ditambah', error.message, 'error'),
      }
    )
  }

  return (
    <>
      <PageIntro
        eyebrow="Kemudahan"
        title="Pengurusan Ruang"
        subtitle="Urus maklumat dan status ruang yang tersedia untuk tempahan."
        action={
          <button className="button-primary" type="button" onClick={() => setModalOpen(true)}>
            <Icon name="fa-plus" /> Tambah Ruang
          </button>
        }
      />
      {venues.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {venues.map((venue) => (
            <article key={venue.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest-50 text-forest-700">
                  <Icon name="fa-building" />
                </span>
                <Badge
                  label={venue.active ? 'Aktif' : 'Tidak Aktif'}
                  tone={venue.active ? 'success' : 'danger'}
                  icon={venue.active ? 'fa-circle-check' : 'fa-pause'}
                />
              </div>
              <h2 className="mt-5 text-base font-extrabold tracking-[-0.04em] text-forest-950">{venue.name}</h2>
              <p className="mt-1 text-xs text-slate-500">{venue.location}</p>
              <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                <div>
                  <span className="form-label">Kapasiti</span>
                  <p className="text-sm font-extrabold text-forest-950">
                    {venue.capacity} <span className="text-xs font-medium text-slate-500">orang</span>
                  </p>
                </div>
              </div>
              <button
                className={`button-${venue.active ? 'secondary' : 'primary'} mt-5 w-full`}
                type="button"
                disabled={toggleVenue.isPending}
                aria-busy={isToggling(venue.id)}
                onClick={() => handleToggle(venue.id, venue.active)}
              >
                {isToggling(venue.id) ? (
                  <>
                    <Icon name="fa-circle-notch" className="fa-spin" /> Menyimpan…
                  </>
                ) : (
                  <>
                    <Icon name={venue.active ? 'fa-pause' : 'fa-play'} /> {venue.active ? 'Nyahaktifkan Ruang' : 'Aktifkan Ruang'}
                  </>
                )}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="Tiada Ruang" text="Tambah ruang pertama untuk mula menerima tempahan." />
      )}
      {modalOpen ? (
        <Modal
          title="Tambah Ruang"
          subtitle="Masukkan maklumat ruang yang akan dipaparkan kepada pengguna."
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button className="button-secondary" type="button" onClick={() => setModalOpen(false)}>
                Batal
              </button>
              <button className="button-primary" type="button" disabled={createVenue.isPending} onClick={handleCreate}>
                {createVenue.isPending ? (
                  <>
                    <Icon name="fa-circle-notch" className="fa-spin" /> Menambah…
                  </>
                ) : (
                  <>
                    <Icon name="fa-plus" /> Tambah Ruang
                  </>
                )}
              </button>
            </>
          }
        >
          <div className="grid gap-4">
            <div>
              <label className="form-label" htmlFor="venue-name">
                Nama Ruang
              </label>
              <input
                className="form-control"
                id="venue-name"
                placeholder="cth. Bilik Perbincangan Perpustakaan"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="venue-location">
                Lokasi
              </label>
              <input
                className="form-control"
                id="venue-location"
                placeholder="Blok · Aras"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="venue-capacity">
                Kapasiti
              </label>
              <input
                className="form-control"
                id="venue-capacity"
                type="number"
                min={1}
                placeholder="24"
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
              />
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  )
}