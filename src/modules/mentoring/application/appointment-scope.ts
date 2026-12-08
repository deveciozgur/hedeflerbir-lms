import "server-only";
import type { Prisma } from "@prisma/client";

/**
 * Sessions that were ever approved: confirmed, completed, or cancelled after approval. Reports, exports and
 * mentor statistics use it, so a PENDING session (or one withdrawn before approval) never counts, matching what
 * mentors and participants were shown.
 */
export const announcedAppointmentWhere = {
  OR: [{ status: { in: ["CONFIRMED", "COMPLETED"] } }, { status: "CANCELLED", approvedAt: { not: null } }],
} satisfies Prisma.AppointmentWhereInput;
