import type { Role } from "@/modules/identity/domain/role";

/**
 * Team invariants: members are participants (STUDENT) and the representative (`Team.representativeId`,
 * the session contact) is an active member. When an admin changes an account, this says what has to go.
 *
 * - Role changes away from STUDENT: the user leaves the team and stops representing it.
 * - Suspension: the user stops representing the team but stays a member, so reactivating them
 *   restores their place (team views already hide inactive members).
 */
export interface TeamCleanup {
  leaveTeam: boolean;
  dropRepresentative: boolean;
}

export function teamCleanupFor(next: { role: Role; isActive: boolean }): TeamCleanup {
  const participant = next.role === "STUDENT";
  return { leaveTeam: !participant, dropRepresentative: !participant || !next.isActive };
}
