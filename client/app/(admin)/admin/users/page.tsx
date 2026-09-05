'use client'

import { useAdminUsers, useToggleUser } from '@/lib/api'
import { Badge, EmptyState, Icon, PageIntro } from '@/components/ui'
import { useToast } from '@/components/toast'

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
            !isActive ? 'Access restored' : 'Access deactivated',
            `${name} is now ${!isActive ? 'active' : 'inactive'}.`
          ),
        onError: (error) => showToast('Could not update access', error.message, 'error'),
      }
    )
  }

  return (
    <>
      <PageIntro
        eyebrow="Access"
        title="People and permissions"
        subtitle="Keep access aligned with who is active on campus. Accounts are created through MITS identity (Zitadel)."
      />
      {users.length ? (
        <>
          <div className="table-wrap hidden md:block">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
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
                      <Badge label={user.roles[0] ?? 'guru_biasa'} tone="gold" icon="fa-id-badge" />
                    </td>
                    <td>
                      <Badge
                        label={user.isActive ? 'Active' : 'Deactivated'}
                        tone={user.isActive ? 'success' : 'danger'}
                        icon={user.isActive ? 'fa-circle-check' : 'fa-ban'}
                      />
                    </td>
                    <td>
                      <button
                        className="button-quiet"
                        type="button"
                        disabled={toggleUser.isPending}
                        onClick={() => handleToggle(user.id, user.name, user.isActive)}
                      >
                        <Icon name={user.isActive ? 'fa-user-slash' : 'fa-user-check'} />{' '}
                        {user.isActive ? 'Deactivate' : 'Reactivate'}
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
                    label={user.isActive ? 'Active' : 'Deactivated'}
                    tone={user.isActive ? 'success' : 'danger'}
                    icon={user.isActive ? 'fa-circle-check' : 'fa-ban'}
                  />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <Badge label={user.roles[0] ?? 'guru_biasa'} tone="gold" icon="fa-id-badge" />
                  <button
                    className="button-quiet"
                    type="button"
                    onClick={() => handleToggle(user.id, user.name, user.isActive)}
                  >
                    <Icon name={user.isActive ? 'fa-user-slash' : 'fa-user-check'} />{' '}
                    {user.isActive ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          title="No people yet"
          text="People appear here after their first sign-in with a MITS identity account."
        />
      )}
    </>
  )
}