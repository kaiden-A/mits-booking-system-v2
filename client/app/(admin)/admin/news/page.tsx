'use client'

import { useState } from 'react'
import { useCreateNews, useDeleteNews, useNews } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'
import { formatDate } from '@/lib/utils'

const categoryLabels: Record<string, string> = {
  Booking: 'Tempahan',
  Facilities: 'Kemudahan',
  General: 'Umum',
  Event: 'Acara',
}

const categories = Object.keys(categoryLabels)

export default function AdminNewsPage() {
  const { data: news = [] } = useNews()
  const createNews = useCreateNews()
  const deleteNews = useDeleteNews()
  const { showToast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Booking')
  const [description, setDescription] = useState('')

  const handlePublish = () => {
    if (!title.trim() || !description.trim()) {
      showToast('Lengkapkan Notis', 'Tajuk dan keterangan diperlukan.', 'error')
      return
    }
    createNews.mutate(
      { title: title.trim(), description: description.trim(), category },
      {
        onSuccess: (created) => {
          setModalOpen(false)
          setTitle('')
          setCategory('Booking')
          setDescription('')
          showToast(
            'Notis Diterbitkan',
            created.emailedCount > 0
              ? `Notis kini dipaparkan dan e-mel dihantar kepada ${created.emailedCount} pengguna.`
              : 'Notis kini dipaparkan kepada pengguna.'
          )
        },
        onError: (error) => showToast('Notis Tidak Dapat Diterbitkan', error.message, 'error'),
      }
    )
  }

  const handleDelete = (id: string) => {
    deleteNews.mutate(id, {
      onSuccess: () => showToast('Notis Dipadam', 'Notis tidak lagi dipaparkan kepada pengguna.'),
      onError: (error) => showToast('Notis Tidak Dapat Dipadam', error.message, 'error'),
    })
  }

  return (
    <>
      <PageIntro
        eyebrow="Notis"
        title="Notis dan Pengumuman"
        subtitle="Terbitkan notis dan pengumuman untuk pengguna sistem."
        action={
          <button className="button-primary" type="button" onClick={() => setModalOpen(true)}>
            <Icon name="fa-plus" /> Terbitkan Notis
          </button>
        }
      />
      {news.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {news.map((item) => (
            <article key={item.id} className="card flex flex-col p-5">
              <div className="flex items-center justify-between gap-3">
                <Badge label={categoryLabels[item.category] ?? item.category} tone="gold" icon="fa-tag" />
                <span className="text-[11px] font-bold text-slate-400">
                  {formatDate(item.createdAt.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
              <h2 className="mt-5 text-base font-extrabold tracking-[-0.04em] text-forest-950">{item.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">{item.description}</p>
              <button
                className="button-quiet mt-5 self-start"
                type="button"
                disabled={deleteNews.isPending}
                onClick={() => handleDelete(item.id)}
              >
                <Icon name="fa-trash-can" /> Padam notis
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="Tiada Notis" text="Terbitkan notis untuk memaklumkan pengguna." />
      )}
      {modalOpen ? (
        <Modal
          title="Terbitkan Notis"
          subtitle="Notis akan dipaparkan kepada pengguna dan dihantar melalui e-mel kepada semua pengguna aktif."
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button className="button-secondary" type="button" onClick={() => setModalOpen(false)}>
                Batal
              </button>
              <button className="button-primary" type="button" disabled={createNews.isPending} onClick={handlePublish}>
                <Icon name="fa-paper-plane" /> Terbitkan Notis
              </button>
            </>
          }
        >
          <div className="grid gap-4">
            <div>
              <label className="form-label" htmlFor="news-title">
                Tajuk
              </label>
              <input
                className="form-control"
                id="news-title"
                placeholder="Masukkan tajuk notis"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="news-category">
                Kategori
              </label>
              <select
                className="form-control"
                id="news-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {categoryLabels[item]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="news-description">
                Keterangan
              </label>
              <textarea
                className="form-control"
                id="news-description"
                placeholder="Masukkan keterangan notis..."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  )
}