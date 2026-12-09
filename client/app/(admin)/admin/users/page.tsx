'use client'

import { useAdminUsers, useToggleUser } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { useToast } from '@/components/toast'
import { roleLabel } from '@/lib/roles'

export default function AdminUsersPage() {
  const { data: users = [] } = useAdminUsers()
  const toggleUser = useToggleUser()
  const { showToast } = useToast()

  const handleToggle = (userId: string, name: string, isActive: boolean) => {
    toggleUser.mutate(
      { userId, isActive: !isActive },
      {
        onSuccess: () =>
          showToast(
            !isActive ? 'Akses dipulihkan' : 'Akses dinyahaktifkan',
            `${name} kini ${!isActive ? 'aktif' : 'tidak aktif'}.`
          ),
        onError: (error) => showToast('Tidak dapat mengemas kini akses', error.message, 'error'),
      }
    )
  }

  const isToggling = (userId: string) =>
    toggleUser.isPending && toggleUser.variables?.userId === userId

  return (
    <>
      <PageIntro
        eyebrow="Akses"
        title="Pengguna dan kebenaran"
        subtitle="Pastikan akses selaras dengan siapa yang aktif di kampus. Akaun dicipta melalui identiti MITS (Zitadel)."
      />
      {users.length ? (
        <>
          <div className="table-wrap hidden md:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>Peranan</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.name}</strong>
                      <span className="mt-1 block text-[11px] text-slate-500">{user.email}</span>
                    </td>
                    <td>
                      <Badge label={roleLabel(user.roles[0] ?? 'guru_biasa')} tone="gold" icon="fa-id-badge" />
                    </td>
                    <td>
                      <Badge
                        label={user.isActive ? 'Aktif' : 'Dinyahaktifkan'}
                        tone={user.isActive ? 'success' : 'danger'}
                        icon={user.isActive ? 'fa-circle-check' : 'fa-ban'}
                      />
                    </td>
                    <td>
                      <button
                        className="button-quiet"
                        type="button"
                        disabled={toggleUser.isPending}
                        aria-busy={isToggling(user.id)}
                        onClick={() => handleToggle(user.id, user.name, user.isActive)}
                      >
                        {isToggling(user.id) ? (
                          <>
                            <Icon name="fa-circle-notch" className="fa-spin" /> Menyimpan…
                          </>
                        ) : (
                          <>
                            <Icon name={user.isActive ? 'fa-user-slash' : 'fa-user-check'} />{' '}
                            {user.isActive ? 'Nyahaktifkan' : 'Aktifkan semula'}
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:hidden">
            {users.map((user) => (
              <article key={user.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-forest-950">{user.name}</h2>
                    <p className="mt-1 break-all text-xs text-slate-500">{user.email}</p>
                  </div>
                  <Badge
                    label={user.isActive ? 'Aktif' : 'Dinyahaktifkan'}
                    tone={user.isActive ? 'success' : 'danger'}
                    icon={user.isActive ? 'fa-circle-check' : 'fa-ban'}
                  />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <Badge label={roleLabel(user.roles[0] ?? 'guru_biasa')} tone="gold" icon="fa-id-badge" />
                  <button
                    className="button-quiet"
                    type="button"
                    disabled={toggleUser.isPending}
                    aria-busy={isToggling(user.id)}
                    onClick={() => handleToggle(user.id, user.name, user.isActive)}
                  >
                    {isToggling(user.id) ? (
                      <>
                        <Icon name="fa-circle-notch" className="fa-spin" /> Menyimpan…
                      </>
                    ) : (
                      <>
                        <Icon name={user.isActive ? 'fa-user-slash' : 'fa-user-check'} />{' '}
                        {user.isActive ? 'Nyahaktifkan' : 'Aktifkan semula'}
                      </>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="Belum ada pengguna"
          text="Pengguna akan muncul di sini selepas log masuk pertama dengan akaun identiti MITS."
        />
      )}
    </>
  )
}