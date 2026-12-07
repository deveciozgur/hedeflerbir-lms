"use client";

import Link from "next/link";
import { ArrowRight, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { PersonSummary } from "@/modules/people/domain/person";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";
import type { InstructorDetail } from "../application/instructor-directory.queries";

/** Instructors as the shared person cards; the right-side sheet adds the courses they teach and a message form. */
export function InstructorDirectory({ instructors }: { instructors: InstructorDetail[] }) {
  const people: PersonSummary[] = instructors.map((i) => ({
    id: i.id,
    name: i.name,
    surname: i.surname,
    avatarUrl: i.avatarUrl,
    role: "INSTRUCTOR",
    school: null,
    department: null,
    about: i.bio,
    title: i.title,
    expertiseArea: i.expertiseArea,
  }));
  const details = Object.fromEntries(
    instructors.map((instructor) => [
      instructor.id,
      <section key={instructor.id} aria-label="Verdiği eğitimler" className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold">Verdiği eğitimler</h3>
        {instructor.courses.length === 0 ? (
          <p className="text-sm text-muted-foreground">Bu eğitmene atanmış bir eğitim bulunmuyor.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {instructor.courses.map((course) => (
              <li key={course.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface-sunken p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{course.title}</span>
                  {course.enrolled ? <Badge variant="success">Kayıtlısın</Badge> : null}
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">{course.description}</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs text-subtle">
                    <Layers className="size-3.5" aria-hidden />
                    <span className="font-mono tabular-nums">{course.sessionCount}</span> oturum
                  </span>
                  {course.enrolled ? (
                    <Link
                      href={`/courses/${course.slug}`}
                      className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-brand-soft outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
                    >
                      Eğitime git <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>,
    ]),
  );

  return <PersonCardGrid people={people} details={details} canMessage emptyTitle="Henüz eğitmen yok" />;
}
