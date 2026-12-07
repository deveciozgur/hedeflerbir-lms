/** Minimal shape of a session row for brief de-duplication (the team's name and session contact). */
interface BriefRow {
  id: string;
  team: { name: string | null; contactEmail: string };
}

/**
 * Ids of the sessions whose team already appeared earlier in the list. Their cards fold the team brief
 * (problem, representative, members) so a team with several sessions isn't described in full each time.
 */
export function repeatedBriefIds(rows: readonly BriefRow[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const row of rows) {
    const key = row.team.name ?? row.team.contactEmail;
    if (seen.has(key)) repeated.add(row.id);
    else seen.add(key);
  }
  return repeated;
}
