import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Roles shown in manager pickers until an admin changes it (roles.in_manager_list). */
export const DEFAULT_MANAGER_ROLE_SLUGS = ['manager', 'team_leader', 'hr', 'super_admin']

export function roleInManagerList(role: { slug: string; in_manager_list?: boolean | null }) {
  return role.in_manager_list ?? DEFAULT_MANAGER_ROLE_SLUGS.includes(role.slug)
}

type PersonWithRoles = {
  id: string
  status?: string | null
  user_roles?: { roles?: { slug: string } | null }[] | null
}

/**
 * Ids of active people who may be picked as a manager: people holding a role
 * that is shown in manager lists (Organization Roles & Access). Null while it
 * is not known, and then pickers show everyone as before.
 *
 * `fallbackUsers` (users with their roles, which admins can read) are used
 * with the default roles until the database function exists.
 */
export function useManagerCandidateIds(fallbackUsers?: PersonWithRoles[]): Set<string> | null {
  // Under 'users' so any user, role or status change refreshes it.
  const query = useQuery({
    queryKey: ['users', 'manager-candidates'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('manager_candidate_ids')
      if (error) {
        // PGRST202 / 42883: the function is not in the database yet.
        if (error.code === 'PGRST202' || error.code === '42883') return null
        throw error
      }
      return (data ?? []) as string[]
    },
  })
  return useMemo(() => {
    if (query.data) return new Set(query.data)
    if (query.data !== null) return null
    const withRoles = (fallbackUsers ?? []).filter((u) => (u.user_roles?.length ?? 0) > 0)
    if (withRoles.length === 0) return null
    return new Set(
      withRoles
        .filter(
          (u) =>
            u.status !== 'inactive' &&
            u.user_roles!.some((ur) => !!ur.roles && roleInManagerList(ur.roles)),
        )
        .map((u) => u.id),
    )
  }, [query.data, fallbackUsers])
}

/**
 * The people to offer in a manager picker. Anyone already chosen (`keep`)
 * stays in the list so the current value still shows.
 */
export function managerOptions<T extends { id: string }>(
  people: T[],
  ids: Set<string> | null,
  keep: (string | null | undefined)[] = [],
): T[] {
  if (!ids) return people
  return people.filter((p) => ids.has(p.id) || keep.includes(p.id))
}
