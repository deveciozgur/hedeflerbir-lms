"use client";

import { fullName } from "@/lib/utils";
import type { PersonSummary } from "@/modules/people/domain/person";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";
import type { MentorProfileModel } from "../application/mentor-directory.queries";
import { SlotPicker } from "./slot-picker";

/** Mentors as the shared person cards; the right-side sheet adds the slot picker (admin: books for a team). */
export function MentorDirectory({
  mentors,
  booking,
}: {
  mentors: MentorProfileModel[];
  /** Admin: book sessions for teams from the sheet. */
  booking?: { teams: Array<{ id: string; name: string }> };
}) {
  const people: PersonSummary[] = mentors.map((m) => ({
    id: m.id,
    name: m.name,
    surname: m.surname,
    avatarUrl: m.avatarUrl,
    role: "MENTOR",
    school: null,
    department: null,
    about: m.bio,
    title: m.title,
    expertiseArea: m.expertiseArea,
  }));
  const details = Object.fromEntries(
    mentors.map((m) => [
      m.id,
      <section key={m.id} aria-label={booking ? "Seans planla" : "Müsaitlik"} className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold">{booking ? "Seans planla" : "Müsaitlik"}</h3>
        <SlotPicker mentorName={fullName(m)} slots={m.slots} booking={booking} />
      </section>,
    ]),
  );

  return <PersonCardGrid people={people} details={details} emptyTitle="Henüz mentor yok" emptyDescription="Programa mentorlar eklendiğinde burada listelenecek." />;
}
