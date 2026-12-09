'use client'

import { useMe } from '@/lib/api'
import { Badge, Icon, PageIntro } from '@/components/ui'
import { roleLabel } from '@/lib/roles'
import { initials } from '@/lib/utils'

export default function ProfilePage() {
  const { data: me } = useMe()
  const primaryRole =
    me?.roles.find((role) => role === 'super_admin') ??
    me?.roles.find((role) => role === 'admin_sekolah') ??
    me?.roles[0]
  const roleName = primaryRole ? roleLabel(primaryRole) : '—'

  return (
    <>
      <PageIntro
        eyebrow="Akaun"
        title="Profil Pengguna"
        subtitle="Maklumat identiti MITS anda diuruskan dengan selamat melalui akaun sekolah."
      />
      <div className="grid gap-6 lg:grid-cols-[0.7fr_1.3fr]">
        <section className="card p-6 text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-4 border-gold-200 bg-forest-100 text-2xl font-extrabold text-forest-800">
            {me?.name ? initials(me.name) : '—'}
          </div>
          <h2 className="mt-4 text-lg font-extrabold tracking-[-0.04em] text-forest-950">{me?.name ?? '…'}</h2>
          <p className="mt-1 text-xs text-slate-500">{me?.email ?? ''}</p>
          <div className="mt-3 flex justify-center">
            <Badge label="Akaun MITS Aktif" tone="success" icon="fa-circle-check" />
          </div>
        </section>
        <section className="card p-6">
          <p className="eyebrow">Maklumat Akaun</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <span className="form-label">Nama Penuh</span>
              <p className="text-sm font-bold text-forest-950">{me?.name ?? '…'}</p>
            </div>
            <div>
              <span className="form-label">Alamat E-mel</span>
              <p className="break-all text-sm font-bold text-forest-950">{me?.email ?? '…'}</p>
            </div>
            <div>
              <span className="form-label">Tahap Akses</span>
              <p className="text-sm font-bold text-forest-950">{roleName}</p>
            </div>
            <div>
              <span className="form-label">Peranan</span>
              <p className="text-sm font-bold text-forest-950">
                {me?.roles.length ? me.roles.map(roleLabel).join(', ') : '—'}
              </p>
            </div>
          </div>
          <div className="mt-7 rounded-xl bg-forest-50 p-4 text-xs leading-5 text-forest-800">
            <Icon name="fa-shield-halved" className="mr-1" />
            Kata laluan, pengesahan berbilang faktor dan sesi diuruskan oleh Zitadel. Anda tidak perlu
            menyimpan kata laluan berasingan untuk sistem ini.
          </div>
        </section>
      </div>
    </>
  )
}