import { surfaceClass } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Same frame as the certificate check: logo, then the result card. */
export default function VerifyLoading() {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-10 bg-background px-4 py-12" role="status" aria-label="Sertifika doğrulanıyor">
      <Skeleton className="h-8 w-40" />
      <div className={cn(surfaceClass, "flex w-full max-w-lg flex-col gap-6 p-8 hover:border-border")}>
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 sm:col-span-2" />
          <Skeleton className="h-10 sm:col-span-2" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <Skeleton className="h-9 w-44" />
      </div>
    </div>
  );
}
