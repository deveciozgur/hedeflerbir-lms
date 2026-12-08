-- Data-only cleanup for the team invariants (src/modules/people/domain/team-membership.ts).
-- Before 2026-12-08, changing a user's role or suspending them left their team links in place.
-- Idempotent: on clean data both statements update 0 rows. Nothing is deleted.

-- 1. Only participants (STUDENT) are team members.
UPDATE "User" SET "teamId" = NULL WHERE "teamId" IS NOT NULL AND "role" <> 'STUDENT';

-- 2. A representative is an active participant who is a member of the team they represent.
UPDATE "Team" t SET "representativeId" = NULL
FROM "User" u
WHERE u."id" = t."representativeId"
  AND (u."role" <> 'STUDENT' OR u."isActive" = false OR u."teamId" IS DISTINCT FROM t."id");
