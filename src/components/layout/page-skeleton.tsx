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
