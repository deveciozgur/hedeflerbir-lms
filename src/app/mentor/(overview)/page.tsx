import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, CalendarClock, CalendarPlus, CheckCircle2, Clock3, ExternalLink } from "lucide-react";
import { BENTO_SPAN, BentoGrid } from "@/components/ui/bento";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressRing } from "@/components/ui/progress-ring";
import { StatTile } from "@/components/ui/stat-tile";
import { formatTime, relativeDayLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { getMentorOverview } from "@/modules/mentoring/application/mentor-portal.queries";
import { repeatedBriefIds } from "@/modules/mentoring/domain/team-brief";
import { MentorAppointmentCard } from "@/modules/mentoring/ui/mentor-appointment-card";

export const metadata: Metadata = { title: "Genel Bakış" };

export default async function MentorOverviewPage() {
  const viewer = await getViewer("MENTOR");
  const o = await getMentorOverview(viewer.id);
  const now = new Date(); // one clock for the session cards' buttons (server and hydration agree)
  const nextSession = o.next[0] ?? null;
  const all = o.completedTotal + o.upcomingCount;
  const completedPct = all === 0 ? 0 : (o.completedTotal / all) * 100;
  // The ring is completed vs planned; the other counts live in the KPI strip.
  const legend = [
    { label: "Tamamlanan seans", value: o.completedTotal, dot: "bg-brand" },
    { label: "Planlanan (onaylı) seans", value: o.upcomingCount, dot: "bg-amber" },
  ];
  const folded = repeatedBriefIds(o.next);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Merhaba, ${viewer.name}`}
        description="Program yönetiminin onayladığı mentorluk seansların ve tanışman gereken ekipler."
        actions={
          <Button asChild variant="outline">
            <Link href="/mentor/availability">
              <CalendarPlus aria-hidden /> Müsaitliğini düzenle
            </Link>
          </Button>
        }
      />

      <BentoGrid>
        <section aria-label="Göstergeler" className="contents">
          <div className={BENTO_SPAN.kpi}>
            <StatTile
              icon={Clock3}
              tone="amber"
              label="Sıradaki seans"
              value={nextSession ? formatTime(nextSession.startTime) : "-"}
              hint={nextSession ? `${relativeDayLabel(nextSession.startTime)} · ${nextSession.team.name ?? "Bireysel seans"}` : "Onaylı seans yok"}
            />
          </div>
          <div className={BENTO_SPAN.kpi}>
            <StatTile icon={CalendarCheck2} tone="brand" label="Yaklaşan seans" value={String(o.upcomingCount)} hint="Onaylanmış ve planlanmış" />
          </div>
          <div className={BENTO_SPAN.kpi}>
            <StatTile
              icon={CheckCircle2}
              tone="cyan"
              label="Tamamlanan seans"
              value={String(o.completedTotal)}
              trend={o.completedThisMonth > 0 ? { label: `+${o.completedThisMonth} bu ay`, tone: "good" } : undefined}
              hint="Program başından beri"
            />
          </div>
          <div className={BENTO_SPAN.kpi}>
            <StatTile
              icon={CalendarPlus}
              tone={o.openSlotCount === 0 ? "magenta" : "neutral"}
              label="Açık seans saati"
              value={String(o.openSlotCount)}
              hint={o.openSlotCount === 0 ? "Müsaitlik eklemen gerekiyor" : "Ekiplere açık boş saatler"}
            />
          </div>
        </section>

        <section aria-labelledby="next-sessions" className={cn(BENTO_SPAN.main, "flex flex-col gap-4")}>
          <div className="flex items-center justify-between">
            <h2 id="next-sessions" className="text-sm font-semibold">
              Yaklaşan mentorluk seansları <span className="font-mono text-xs font-normal text-subtle tabular-nums">{o.upcomingCount}</span>
            </h2>
            {o.upcomingCount > o.next.length ? (
              <Button asChild variant="link" size="sm">
                <Link href="/mentor/appointments">
                  Tümü <ArrowRight aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
          {o.next.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Onaylı seans yok"
              description="Program yönetimi bir ekiple seansını onayladığında ekibin tanıtım kartıyla birlikte burada göreceksin."
            />
          ) : (
            <ul className="flex flex-col gap-4">
              {o.next.map((appointment) => (
                <li key={appointment.id}>
                  <MentorAppointmentCard appointment={appointment} briefFolded={folded.has(appointment.id)} now={now} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Seans raporu" className={BENTO_SPAN.side}>
          <Card className="gap-5 lg:sticky lg:top-20">
            <CardHeader>
              <div>
                <CardTitle>Seans istatistikleri</CardTitle>
                <CardDescription>Gerçekleşen ve planlanan seanslar</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-6">
              <ProgressRing value={completedPct} size={136} strokeWidth={10} label="Tamamlanan seans oranı" />
              <dl className="flex w-full flex-col gap-2.5">
                {legend.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <span className={cn("size-2 rounded-full", row.dot)} aria-hidden />
                      {row.label}
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex w-full flex-col gap-2 border-t border-border pt-4">
                <h3 className="text-xs font-medium text-subtle">Sıradaki görüşme bağlantısı</h3>
                {nextSession ? (
                  nextSession.meetingLink ? (
                    <Button asChild size="sm" variant="outline" className="w-fit">
                      <a href={nextSession.meetingLink} target="_blank" rel="noreferrer noopener">
                        <ExternalLink aria-hidden /> {nextSession.team.name ?? "Seans"} görüşmesine git
                      </a>
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {nextSession.team.name ?? "Sıradaki seans"} için henüz bağlantı yok; seans kartından ekleyebilirsin.
                    </p>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">Yaklaşan onaylı seans yok.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      </BentoGrid>
    </div>
  );
}
