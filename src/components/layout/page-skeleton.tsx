import { surfaceClass } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Shared body for segment-level `loading.tsx` files. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Yükleniyor">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-44 md:col-span-2" />
        <Skeleton className="h-44" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

/** Mirrors `PersonCardGrid`: page header, then compact avatar cards in 1/2/3/4 columns. */
export function PersonGridSkeleton({ label = "Yükleniyor", count = 8 }: { label?: string; count?: number }) {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label={label}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className={cn(surfaceClass, "flex items-center gap-3 px-4 py-3.5")}>
            <Skeleton className="size-10 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Mirrors `MessagesScreen`: title row, then the full-height two-pane card (thread list + conversation). */
export function MessagesSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="Mesajlar yükleniyor">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className={cn(surfaceClass, "grid h-[calc(100dvh-12rem)] min-h-[28rem] overflow-hidden hover:border-border lg:grid-cols-[22rem_1fr]")}>
        <ul className="flex flex-col border-r">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 border-b px-4 py-3">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-full" />
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden flex-col gap-4 p-6 lg:flex">
          <Skeleton className="h-12 w-2/3 rounded-xl" />
          <Skeleton className="ml-auto h-12 w-1/2 rounded-xl" />
          <Skeleton className="h-16 w-3/5 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Mirrors the course player: back link, title + progress, then the outline rail and the lesson stage. */
export function CoursePlayerSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Eğitim yükleniyor">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-20" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-72 max-w-full" />
            <Skeleton className="h-5 w-48" />
          </div>
          <Skeleton className="h-8 w-full sm:w-56" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:gap-10">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 lg:hidden" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="hidden h-9 lg:block" />
          ))}
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="aspect-video w-full rounded-xl" />
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      </div>
    </div>
  );
}

/** Back link, title and meta line shared by detail pages (training, course, assignment). */
function DetailHeaderSkeleton({ badges = false, actions = false }: { badges?: boolean; actions?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <div className="flex flex-col gap-3">
        {badges ? (
          <div className="flex gap-2">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-28 rounded-full" />
          </div>
        ) : null}
        <Skeleton className="h-7 w-80 max-w-full" />
        <div className="flex flex-wrap gap-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-5 w-16" />
        </div>
        {actions ? <Skeleton className="h-9 w-44" /> : null}
      </div>
    </div>
  );
}

function CardBlock({ className, rows = 4 }: { className?: string; rows?: number }) {
  return (
    <div className={cn(surfaceClass, "flex flex-col gap-4 p-6 hover:border-border", className)}>
      <Skeleton className="h-4 w-36" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={cn("h-4", i % 2 ? "w-3/5" : "w-4/5")} />
      ))}
    </div>
  );
}

/** `/trainings/[sessionId]`: header with join buttons, topics + resources beside the assignment column. */
export function TrainingDetailSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Eğitim yükleniyor">
      <DetailHeaderSkeleton badges actions />
      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <CardBlock rows={6} />
          <CardBlock rows={2} />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-24" />
          <CardBlock className="min-h-48" rows={3} />
        </div>
      </div>
    </div>
  );
}

/** `/instructor/courses/[courseId]`: title, tab switch and the list card of the active tab. */
export function CourseManageSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Eğitim yükleniyor">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-7 w-72 max-w-full" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-80 max-w-full" />
          </div>
        </div>
      </div>
      <ul className={cn(surfaceClass, "flex flex-col divide-y divide-border hover:border-border")}>
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3.5 w-40" />
            </div>
            <Skeleton className="h-8 w-28" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `/instructor/assignments/[assignmentId]`: header, then the roster rail beside the grading workspace. */
export function GradingDeskSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Ödev yükleniyor">
      <DetailHeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <ul className={cn(surfaceClass, "flex flex-col divide-y divide-border hover:border-border lg:self-start")}>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-8 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-16" />
              </div>
            </li>
          ))}
        </ul>
        <div className={cn(surfaceClass, "flex flex-col gap-4 p-6 hover:border-border")}>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-[28rem] w-full rounded-lg" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}

/** `/admin/reports`: demographic cards, attendance and mentoring tables, then the metric tiles and charts. */
export function ReportsSkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Raporlar yükleniyor">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <CardBlock rows={4} />
        <CardBlock rows={4} />
        <CardBlock rows={4} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <CardBlock className="min-h-72" rows={6} />
        <CardBlock className="min-h-72" rows={6} />
      </div>
    </div>
  );
}

/** `/mentor/availability`: weekly planner grid, then the add form beside the upcoming slot list. */
export function AvailabilitySkeleton() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-label="Müsaitlik yükleniyor">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className={cn(surfaceClass, "flex flex-col gap-4 p-6 hover:border-border")}>
        <div className="flex items-end justify-between gap-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Skeleton className="h-[33rem] w-full rounded-lg" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <CardBlock className="lg:self-start" rows={5} />
        <CardBlock rows={6} />
      </div>
    </div>
  );
}
