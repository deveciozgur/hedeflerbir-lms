import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { BadgeMedallion, type BadgeGridItem } from "./badge-grid";

/** Dashboard badge vitrine: a 3x3 grid with the same medallions as the profile grid. */
export function BadgeShowcase({ badges, href = "/profile" }: { badges: BadgeGridItem[]; href?: string }) {
  const earned = badges.filter((b) => b.awardedAt).length;

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          Rozetler <span className="font-mono text-xs font-normal text-subtle tabular-nums">{earned}/{badges.length}</span>
        </CardTitle>
        <Link href={href} className="rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          Tümü
        </Link>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
          {badges.map((badge) => {
            const isEarned = badge.awardedAt !== null;
            return (
              <li key={badge.code} className="flex flex-col items-center gap-1.5 text-center" title={badge.description}>
                <BadgeMedallion icon={badge.icon} earned={isEarned} size="sm" />
                <span className={cn("line-clamp-2 text-[11px] leading-tight", isEarned ? "font-medium" : "text-muted-foreground")}>
                  {badge.name}
                  <span className="sr-only">{isEarned ? " (kazanıldı)" : " (kilitli)"}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
