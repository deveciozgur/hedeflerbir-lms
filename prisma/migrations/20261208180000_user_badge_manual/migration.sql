-- AlterTable
ALTER TABLE "UserBadge" ADD COLUMN "manual" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: badges an admin gave by hand are recorded in the audit log ("badge.awarded" on the participant,
-- metadata.badge = code). Mark those as manual so the new rule sync never takes them back.
UPDATE "UserBadge" AS ub
SET "manual" = true
FROM "Badge" AS b, "AuditLog" AS a
WHERE ub."badgeId" = b."id"
  AND a."action" = 'badge.awarded'
  AND a."targetId" = ub."userId"
  AND a."metadata"->>'badge' = b."code";
