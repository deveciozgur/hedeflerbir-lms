"use server";

import { z } from "zod";
import { db, isRestrictViolation } from "@/server/db";
import { requireRole } from "@/server/auth/guards";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { generateSlots, partitionConflicts, validateWindow } from "../domain/availability";
import { appointmentIdSchema, availabilityInputSchema, weeklyAvailabilitySchema } from "../domain/schemas";
import { cellsToRanges } from "../domain/weekly-template";
import { syncTemplateSlots } from "./weekly-availability.service";
import { revalidateMentoring } from "./mentoring-shared";

// Mentor: published availability (one-off slots and the weekly template).

export async function addAvailabilityAction(input: unknown): Promise<ActionResult<{ created: number; skipped: number }>> {
  const mentor = await requireRole("MENTOR");

  const parsed = availabilityInputSchema.safeParse(input);
  if (!parsed.success) return fail("Lütfen alanları kontrol edin.", z.flattenError(parsed.error).fieldErrors);

  const window = { start: new Date(parsed.data.start), end: new Date(parsed.data.end) };
  const windowError = validateWindow(window, parsed.data.slotMinutes);
  if (windowError) return fail(windowError);

  const candidates = generateSlots(window, parsed.data.slotMinutes, parsed.data.repeatWeeks);
  const last = candidates.at(-1);
  if (!last) return fail("Bu aralıkta oluşturulacak seans saati bulunamadı.");

  const existing = await db.mentorSlot.findMany({
    where: { mentorId: mentor.id, startTime: { lt: last.end }, endTime: { gt: window.start } },
    select: { startTime: true, endTime: true },
  });
  const { accepted, skipped } = partitionConflicts(
    candidates,
    existing.map((s) => ({ start: s.startTime, end: s.endTime })),
  );
  if (accepted.length === 0) return fail("Seçilen saatlerin tamamı mevcut seans saatleriyle çakışıyor.");

  const { count } = await db.mentorSlot.createMany({
    data: accepted.map((slot) => ({ mentorId: mentor.id, startTime: slot.start, endTime: slot.end })),
    skipDuplicates: true,
  });

  revalidateMentoring();
  return ok({ created: count, skipped: skipped + (accepted.length - count) });
}

/** Replaces the weekly template and regenerates the rolling window of slots from it. */
export async function saveWeeklyAvailabilityAction(input: unknown): Promise<ActionResult<{ created: number; removed: number }>> {
  const mentor = await requireRole("MENTOR");
  const parsed = weeklyAvailabilitySchema.safeParse(input);
  if (!parsed.success) return fail("Geçersiz haftalık plan.");

  const ranges = cellsToRanges(parsed.data.cells);
  await db.$transaction([
    db.mentorAvailability.deleteMany({ where: { mentorId: mentor.id } }),
    db.mentorAvailability.createMany({
      data: ranges.map((r) => ({ mentorId: mentor.id, ...r, slotDurationMinutes: parsed.data.slotMinutes })),
    }),
  ]);
  const result = await syncTemplateSlots(mentor.id, { prune: true });

  revalidateMentoring();
  return ok(result);
}

export async function removeSlotAction(slotId: unknown): Promise<ActionResult> {
  const mentor = await requireRole("MENTOR");
  const id = appointmentIdSchema.safeParse(slotId);
  if (!id.success) return fail("Geçersiz seans saati.");

  // A session booked in between makes the delete hit the Restrict relation; then the slot is closed instead.
  const { count } = await db.mentorSlot
    .deleteMany({ where: { id: id.data, mentorId: mentor.id, isBooked: false, appointments: { none: {} } } })
    .catch((error: unknown) => {
      if (isRestrictViolation(error)) return { count: 0 };
      throw error;
    });
  if (count === 0) {
    // Slots with historical (cancelled) appointments are kept for reporting; just close them.
    const closed = await db.mentorSlot.updateMany({
      where: { id: id.data, mentorId: mentor.id, isBooked: false },
      data: { isBooked: true },
    });
    if (closed.count === 0) return fail("Rezerve edilmiş bir seans saati kaldırılamaz. Önce randevuyu iptal edin.");
  }

  revalidateMentoring();
  return ok(undefined);
}
