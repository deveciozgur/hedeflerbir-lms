import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, CalendarClock, Clapperboard, Layers, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { surfaceClass } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime } from "@/lib/format";
import { cn, focusRing } from "@/lib/utils";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { getInstructorTrainings } from "@/modules/learning/application/trainings.queries";
import { TrainingCard } from "@/modules/learning/ui/training-card";
import { getInstructorCourseSummaries } from "@/modules/learning/application/instructor-courses.queries";

export const metadata: Metadata = { title: "Eğitimlerim" };

export default async function InstructorCoursesPage() {
  const viewer = await getViewer("INSTRUCTOR");
  const [trainings, courses] = await Promise.all([getInstructorTrainings(viewer.id), getInstructorCourseSummaries(viewer.id)]);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Eğitimlerim" description="Sana atanmış eğitimler, oturumlar ve katılımcı listeleri." />
      {trainings.length > 0 ? (
        <section aria-labelledby="trainings-heading" className="flex flex-col gap-4">
          <h2 id="trainings-heading" className="text-sm font-semibold tracking-tight">
            Canlı eğitimler
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {trainings.map((training) => (
              <li key={training.id}>
                <TrainingCard
                  training={training}
                  footer={
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono tabular-nums">
                        {training.rollTaken ? `${training.present}/${training.recorded} katıldı` : `${training.enrolled} katılımcı`}
                      </span>{" "}
                      · {training.assignments.length > 0 ? `${training.assignments.length} ödev` : "Ödev yok"}
                    </p>
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {courses.length > 0 && trainings.length > 0 ? <h2 className="text-sm font-semibold tracking-tight">Kurslar</h2> : null}
      {courses.length === 0 ? trainings.length > 0 ? null : (
        <EmptyState
          icon={BookOpen}
          title="Atanmış eğitim yok"
          description="Yönetici sana bir eğitim atadığında oturumları buradan yöneteceksin."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {courses.map((course) => (
            <li key={course.id}>
              <Link
                href={`/instructor/courses/${course.id}`}
                className={cn(surfaceClass, "flex h-full flex-col gap-4 p-5 hover:bg-accent", focusRing)}
              >
                <div className="flex flex-col gap-1.5">
                  <h2 className="text-sm font-semibold tracking-tight">{course.title}</h2>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{course.description}</p>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5" aria-hidden /> {course.enrolled} katılımcı
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="size-3.5" aria-hidden /> {course.sessionCount} oturum
                  </span>
                  {course.nextSession ? (
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarClock className="size-3.5" aria-hidden /> <span className="font-mono tabular-nums">{formatDateTime(course.nextSession)}</span>
                    </span>
                  ) : null}
                  {course.missingRecordings > 0 ? (
                    <Badge variant="warning">
                      <Clapperboard aria-hidden /> {course.missingRecordings} kayıt eksik
                    </Badge>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
