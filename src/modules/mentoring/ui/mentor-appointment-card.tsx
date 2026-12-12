"use client";

import { BadgeCheck, CheckCircle2, ChevronDown, Mail, NotebookPen, Target, UserRoundCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AddToCalendar } from "@/components/ui/add-to-calendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatDateTimeRange } from "@/lib/format";
import { RelativeTime } from "@/components/ui/relative-time";
import type { ActionResult } from "@/lib/action-result";
import { cn, focusRing, fullName } from "@/lib/utils";
import { approveAppointmentAction, cancelAppointmentAction, completeAppointmentAction } from "../application/session-lifecycle.actions";
import type { MentorAppointmentRow } from "../application/mentor-portal.queries";
import { APPOINTMENT_STATUS_LABELS, canApprove, canCancel, canComplete } from "../domain/appointment-policy";
import { appointmentCalendarEvent, appointmentIcsHref } from "../domain/calendar-event";
import { MeetingLinkField } from "./meeting-link-field";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";

const STATUS_VARIANT = { PENDING: "warning", CONFIRMED: "brand", COMPLETED: "success", CANCELLED: "outline" } as const;

/**
 * Session card with the requesting team's brief (members, departments, focus area). Sessions run on external links.
 * `briefFolded`: the team already appeared higher in the list, so its brief sits behind a "Ekip özeti" disclosure.
 * `now` comes from the server page, so the buttons rendered on the server and on hydration always agree.
 */
export function MentorAppointmentCard({
  appointment: a,
  showActions = true,
  briefFolded = false,
  now,
}: {
  appointment: MentorAppointmentRow;
  showActions?: boolean;
  briefFolded?: boolean;
  now: Date;
}) {
  const { team } = a;
  const title = team.name ?? fullName(team.members[0] ?? { name: "Katılımcı", surname: "" });
  const cancellable = showActions && canCancel(a, now).allowed;
  const completable = showActions && canComplete(a, now).allowed;
  // Only admins load PENDING sessions, so the approve button appears on the admin page alone.
  const approvable = showActions && canApprove(a, now).allowed;

  const focus = (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Target className="size-3.5" aria-hidden /> Projede çözmek istedikleri sorun
      </h3>
      <p className="text-sm text-pretty break-words">{team.focusArea ?? "Ekip henüz eklemedi."}</p>
    </div>
  );
  const sessionDetails = (
    <>
      {a.notes ? (
        <div className="rounded-lg bg-muted/60 p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Seans notu</p>
          <p className="text-sm whitespace-pre-wrap break-words">{a.notes}</p>
        </div>
      ) : null}
      {a.adminNotes ? (
        <div className="rounded-lg border border-dashed border-border p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <NotebookPen className="size-3.5" aria-hidden /> Yönetici notu (yalnızca yöneticiler görür)
          </p>
          <p className="text-sm whitespace-pre-wrap break-words">{a.adminNotes}</p>
        </div>
      ) : null}
      {a.status === "PENDING" || a.status === "CONFIRMED" ? (
        <MeetingLinkField appointmentId={a.id} link={a.meetingLink} editable={showActions && a.endTime > now} />
      ) : null}
    </>
  );
  const members = (
    <div className="flex flex-col gap-3">
      {team.representative ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <UserRoundCheck className="size-3.5" aria-hidden /> Ekip temsilcisi:
          <span className="font-medium text-foreground">{fullName(team.representative)}</span>
        </p>
      ) : null}
      <h3 className="text-xs font-medium text-muted-foreground">Ekip üyeleri ({team.members.length})</h3>
      <ul className="flex flex-col gap-2">
        {team.members.map((member) => (
          <li key={member.id} className="flex items-center gap-2.5">
            <UserAvatar user={member} className="size-7" />
            <span className="min-w-0">
              <span className="block truncate text-sm">{fullName(member)}</span>
              {member.department ? <span className="block truncate text-xs text-muted-foreground">{member.department}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <Card>
      <CardHeader className="flex-col sm:flex-row">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-brand-soft" aria-hidden>
            <Users className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="text-xs font-mono tabular-nums text-muted-foreground">
              <time dateTime={a.startTime.toISOString()}>
                {formatDateTimeRange(a.startTime, a.endTime)}
              </time>
              {a.status === "CONFIRMED" ? (
                <>
                  {" · "}
                  <RelativeTime date={a.startTime} />
                </>
              ) : null}
            </p>
          </div>
        </div>
        <Badge variant={STATUS_VARIANT[a.status]}>{APPOINTMENT_STATUS_LABELS[a.status]}</Badge>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {briefFolded ? (
          <>
            {sessionDetails}
            <details className="group rounded-lg border border-border">
              <summary className={cn("flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden", focusRing)}>
                <Users className="size-3.5" aria-hidden /> Ekip özeti
                <span className="font-mono tabular-nums">({team.members.length} üye)</span>
                <ChevronDown className="ml-auto size-4 transition-transform duration-150 group-open:rotate-180" aria-hidden />
              </summary>
              <div className="grid gap-5 border-t border-border p-3 md:grid-cols-2">
                {focus}
                {members}
              </div>
            </details>
          </>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              {focus}
              {sessionDetails}
            </div>
            {members}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t pt-4">
          {a.status === "CONFIRMED" && a.startTime > now ? (
            <AddToCalendar
              event={appointmentCalendarEvent({ id: a.id, startTime: a.startTime, endTime: a.endTime, meetingLink: a.meetingLink, withName: title })}
              icsHref={appointmentIcsHref(a.id)}
            />
          ) : null}
          <Button asChild size="sm" variant="outline">
            <a href={`mailto:${team.contactEmail}`}>
              <Mail aria-hidden /> İletişim
            </a>
          </Button>
          {approvable ? (
            <ConfirmActionButton
              label={
                <>
                  <BadgeCheck aria-hidden /> Onayla
                </>
              }
              title="Seansı onayla"
              description={`${title} ile seans onaylanacak; mentor ve ekip üyeleri panellerinde görecek ve bildirim alacak.`}
              confirmLabel="Onayla"
              successMessage="Seans onaylandı"
              action={approveAppointmentAction.bind(null, a.id)}
            />
          ) : null}
          {completable ? <AppointmentActionButton kind="complete" name={title} action={() => completeAppointmentAction(a.id)} /> : null}
          {cancellable ? <AppointmentActionButton kind="cancel" name={title} action={() => cancelAppointmentAction(a.id)} /> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function AppointmentActionButton({
  kind,
  name,
  action,
}: {
  kind: "complete" | "cancel";
  name: string;
  action: () => Promise<ActionResult>;
}) {
  return kind === "complete" ? (
    <ConfirmActionButton
      label={
        <>
          <CheckCircle2 aria-hidden /> Tamamlandı
        </>
      }
      title="Seansı tamamlandı olarak işaretle"
      description={`${name} ile yapılan seans tamamlandı olarak kaydedilecek ve analitiklere yansıyacak.`}
      confirmLabel="Tamamlandı olarak işaretle"
      successMessage="Seans tamamlandı"
      action={action}
    />
  ) : (
    <ConfirmActionButton
      label="İptal et"
      title="Seansı iptal et"
      description={`${name} ile seans iptal edilecek.`}
      confirmLabel="Seansı iptal et"
      successMessage="Seans iptal edildi"
      destructive
      action={action}
    />
  );
}
