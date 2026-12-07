"use client";

import { Video } from "lucide-react";
import { AddToCalendar } from "@/components/ui/add-to-calendar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatDateTime, formatTime } from "@/lib/format";
import { fullName } from "@/lib/utils";
import type { StudentAppointment } from "../application/mentor-directory.queries";
import { appointmentCalendarEvent, appointmentIcsHref } from "../domain/calendar-event";

export function StudentAppointments({ appointments }: { appointments: StudentAppointment[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ekibinin yaklaşan seansları</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {appointments.map((a) => {
            return (
              <li key={a.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <UserAvatar user={a.mentor} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{fullName(a.mentor)}</span>
                    <time dateTime={a.startTime.toISOString()} className="block text-xs tabular-nums text-muted-foreground">
                      {formatDateTime(a.startTime)} - {formatTime(a.endTime)}
                    </time>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AddToCalendar
                    event={appointmentCalendarEvent({ id: a.id, startTime: a.startTime, endTime: a.endTime, meetingLink: a.meetingLink, withName: fullName(a.mentor) })}
                    icsHref={appointmentIcsHref(a.id)}
                  />
                  {a.meetingLink ? (
                    <Button asChild size="sm" variant="secondary">
                      <a href={a.meetingLink} target="_blank" rel="noopener noreferrer">
                        <Video aria-hidden /> Katıl
                      </a>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
