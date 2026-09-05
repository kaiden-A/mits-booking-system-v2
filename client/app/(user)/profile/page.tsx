'use client'

import { useMe } from '@/lib/api'
import { Badge, Icon, PageIntro } from '@/components/ui'
import { useToast } from '@/components/toast'
import { initials } from '@/lib/utils'

export default function ProfilePage() {
  const { data: me } = useMe()
  const { showToast } = useToast()
  const roleLabel = me?.roles.includes('super_admin')
    ? 'Super admin'
    : me?.roles.includes('admin_sekolah')
      ? 'Administrator'
      : me?.roles.includes('guru_biasa')
        ? 'Standard user'
        : 'Standard user'

  return (
    <>
      <PageIntro
        eyebrow="Account"
        title="Your profile"
        subtitle="Your MITS identity is managed securely through the school account."
      />
      <div className="grid gap-6 lg:grid-cols-[0.7fr_1.3fr]">
        <section className="card p-6 text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-4 border-gold-200 bg-forest-100 text-2xl font-extrabold text-forest-800">
            {me?.name ? initials(me.name) : '—'}
          </div>
          <h2 className="mt-4 text-lg font-extrabold tracking-[-0.04em] text-forest-950">{me?.name ?? '…'}</h2>
          <p className="mt-1 text-xs text-slate-500">{me?.email ?? ''}</p>
          <div className="mt-3 flex justify-center">
            <Badge label="Active MITS account" tone="success" icon="fa-circle-check" />
          </div>
          <button
            className="button-secondary mt-6 w-full"
            type="button"
            onClick={() =>
              showToast(
                'Zitadel account centre',
                'This will open your secure identity settings (password, MFA, sessions).'
              )
            }
          >
            <Icon name="fa-arrow-up-right-from-square" /> Manage account security
          </button>
        </section>
        <section className="card p-6">
          <p className="eyebrow">Account information</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <span className="form-label">Full name</span>
              <p className="text-sm font-bold text-forest-950">{me?.name ?? '…'}</p>
            </div>
            <div>
              <span className="form-label">Email address</span>
              <p className="break-all text-sm font-bold text-forest-950">{me?.email ?? '…'}</p>
            </div>
            <div>
              <span className="form-label">Access level</span>
              <p className="text-sm font-bold text-forest-950">{roleLabel}</p>
            </div>
            <div>
              <span className="form-label">Roles</span>
              <p className="text-sm font-bold text-forest-950">
                {me?.roles.length ? me.roles.join(', ') : '—'}
              </p>
            </div>
          </div>
          <div className="mt-7 rounded-xl bg-forest-50 p-4 text-xs leading-5 text-forest-800">
            <Icon name="fa-shield-halved" className="mr-1" />
            Passwords, multi-factor authentication, and sessions are managed by Zitadel. You will not need to
            maintain a separate booking password.
          </div>
        </section>
      </div>
    </>
  )
}