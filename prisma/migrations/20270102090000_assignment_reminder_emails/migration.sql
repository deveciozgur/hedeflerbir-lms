-- E-mailed assignment reminders: a per-user opt-out and a "sent" marker on the reminder notification.
-- Both columns are additive and have defaults, so the previous application version keeps working.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "emailedAt" TIMESTAMP(3);
