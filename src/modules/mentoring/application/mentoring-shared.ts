import "server-only";
import { revalidatePath } from "next/cache";
import type { SessionUser } from "@/server/auth/guards";
import type { AppointmentActor } from "../domain/appointment-transition";

/** Shared by the mentoring actions (a "use server" file may only export async functions). */

export const partySelect = { name: true, surname: true, email: true } as const;

export const revalidateMentoring = () => {
  revalidatePath("/mentors", "layout");
  revalidatePath("/mentor", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard");
};

/** The signed-in user as `appointmentTransition()` sees them for one session. */
export const actorFor = (user: SessionUser, appointment: { mentorId: string; studentId: string }): AppointmentActor => ({
  role: user.role,
  isMentor: user.id === appointment.mentorId,
  isContact: user.id === appointment.studentId,
});
