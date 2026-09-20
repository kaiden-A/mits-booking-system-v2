export const ADMIN_ROLES = ['admin_sekolah', 'super_admin']

export function hasAdminRole(roles: string[] | undefined | null): boolean {
  if (!roles) return false
  return roles.some((role) => ADMIN_ROLES.includes(role))
}