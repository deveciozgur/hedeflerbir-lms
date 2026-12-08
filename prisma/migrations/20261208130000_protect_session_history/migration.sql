-- Protect session history: roll calls, graded submissions and mentoring sessions are no longer deleted as a
-- side effect of deleting a training, an assignment or a mentor slot (ON DELETE CASCADE -> RESTRICT).
-- New appointments default to PENDING, and a slot can hold at most one PENDING/CONFIRMED session.
-- Wrapped in one transaction: if existing data violates the unique index, nothing is applied.
-- Check first (must return 0 rows):
--   SELECT "slotId", count(*) FROM "Appointment" WHERE status IN ('PENDING','CONFIRMED') GROUP BY "slotId" HAVING count(*) > 1;

BEGIN;

-- DropForeignKey
ALTER TABLE "Appointment" DROP CONSTRAINT "Appointment_slotId_fkey";

-- DropForeignKey
ALTER TABLE "SessionAttendance" DROP CONSTRAINT "SessionAttendance_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "Submission" DROP CONSTRAINT "Submission_assignmentId_fkey";

-- AlterTable
ALTER TABLE "Appointment" ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- AddForeignKey
ALTER TABLE "SessionAttendance" ADD CONSTRAINT "SessionAttendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CourseSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "MentorSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Partial unique index Prisma can't express (see the comment on Appointment in schema.prisma).
CREATE UNIQUE INDEX "Appointment_active_slot_key" ON "Appointment"("slotId") WHERE "status" IN ('PENDING', 'CONFIRMED');

COMMIT;
