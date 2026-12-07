-- AlterTable
ALTER TABLE "MentorSlot" ADD COLUMN     "adHoc" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AppointmentAttendee" (
    "appointmentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentAttendee_pkey" PRIMARY KEY ("appointmentId","userId")
);

-- CreateIndex
CREATE INDEX "AppointmentAttendee_userId_idx" ON "AppointmentAttendee"("userId");

-- AddForeignKey
ALTER TABLE "AppointmentAttendee" ADD CONSTRAINT "AppointmentAttendee_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentAttendee" ADD CONSTRAINT "AppointmentAttendee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Supabase exposes "public" through its REST API: lock out anon access (the app connects as the owner).
ALTER TABLE "AppointmentAttendee" ENABLE ROW LEVEL SECURITY;

-- Backfill completed sessions: the session contact plus the team's current members. Membership at the time
-- was never recorded, so this is the closest history available; new completions record it exactly.
INSERT INTO "AppointmentAttendee" ("appointmentId", "userId")
SELECT a."id", a."studentId" FROM "Appointment" a WHERE a."status" = 'COMPLETED'
UNION
SELECT a."id", u."id" FROM "Appointment" a JOIN "User" u ON u."teamId" = a."teamId"
WHERE a."status" = 'COMPLETED' AND a."teamId" IS NOT NULL
ON CONFLICT DO NOTHING;
