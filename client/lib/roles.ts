export const ADMIN_ROLES = ['admin_sekolah', 'super_admin']

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super admin',
  admin_sekolah: 'Pentadbir sekolah',
  guru_biasa: 'Guru biasa',
}

export function hasAdminRole(roles: string[] | undefined | null): boolean {
  if (!roles) return false
  return roles.some((role) => ADMIN_ROLES.includes(role))
}

export function roleLabel(role: string | undefined | null): string {
  if (!role) return ''
  return ROLE_LABELS[role] ?? role
}
