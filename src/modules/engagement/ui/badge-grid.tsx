import { BarChart3, Compass, Globe2, Lightbulb, Lock, Presentation, Rocket, Sparkles, type LucideIcon } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BadgeIcon } from "../domain/badges";

export const BADGE_ICONS: Record<BadgeIcon, LucideIcon> = {
  globe: Globe2,
  lightbulb: Lightbulb,
  chart: BarChart3,
  sparkles: Sparkles,
  rocket: Rocket,
  presentation: Presentation,
  compass: Compass,
};

export interface BadgeGridItem {
  code: string;
  name: string;
  description: string;
  icon: BadgeIcon;
  awardedAt: Date | null;
  progress: number;
}

/** The round badge icon shared by the profile grid and the dashboard showcase: earned in brand colour, locked muted with a lock. */
export function BadgeMedallion({ icon, earned, size = "md" }: { icon: BadgeIcon; earned: boolean; size?: "sm" | "md" }) {
  const Icon = BADGE_ICONS[icon];
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        size === "md" ? "size-12" : "size-11",
        earned ? "bg-brand/10 text-brand ring-4 ring-brand/10" : "bg-muted text-muted-foreground",
      )}
      aria-hidden
    >
      <Icon className="size-5" />
      {!earned ? (
        <span className={cn("absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full border bg-background", size === "md" ? "size-5" : "size-4")}>
          <Lock className={size === "md" ? "size-2.5" : "size-2"} />
        </span>
      ) : null}
    </span>
  );
}

/** Earned badges in full color with the award date; locked ones muted with progress toward the criterion. */
export function BadgeGrid({ badges, compact = false }: { badges: BadgeGridItem[]; compact?: boolean }) {
  return (
    <ul className={cn("grid gap-3", compact ? "grid-cols-3 sm:grid-cols-5 xl:grid-cols-9" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5")}>
      {badges.map((badge) => {
        const earned = badge.awardedAt !== null;
        const pct = Math.round(badge.progress * 100);
        return (
          <li
            key={badge.code}
            className={cn("flex flex-col items-center gap-2 rounded-xl border p-4 text-center", earned ? "bg-card" : "bg-muted/30")}
          >
            <BadgeMedallion icon={badge.icon} earned={earned} />
            <span className={cn("text-sm font-medium", !earned && "text-muted-foreground")}>
              {badge.name}
              <span className="sr-only">{earned ? " (kazanıldı)" : " (kilitli)"}</span>
            </span>
            {compact ? null : <span className="text-xs text-pretty text-muted-foreground">{badge.description}</span>}
            {compact ? null : earned && badge.awardedAt ? (
              <time dateTime={badge.awardedAt.toISOString()} className="mt-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                {formatDate(badge.awardedAt)}
              </time>
            ) : (
              <span className="mt-auto flex w-full flex-col gap-1">
                <Progress value={pct} aria-label={`${badge.name} ilerlemesi`} className="h-1" indicatorClassName="bg-muted-foreground/40" />
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">%{pct}</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
