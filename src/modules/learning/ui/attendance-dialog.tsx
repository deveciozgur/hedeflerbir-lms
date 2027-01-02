"use client";

import { useState, useTransition } from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { UserAvatar } from "@/components/ui/user-avatar";
import { cn, focusRing, fullName } from "@/lib/utils";
import { getRollCallAction, saveAttendanceAction } from "../application/learning.actions";
import { ATTENDANCE_LABELS, rollCallChanges, type AttendanceStatus } from "../domain/attendance";

type RollRecord = { studentId: string; status: AttendanceStatus };
type RollStudent = { id: string; name: string; surname: string; avatarUrl: string | null };

/**
 * Either the roster and saved statuses come with the page (`roster` + `session.attendance`), or, on pages that list
 * many trainings, only counts do (`participants` + `session.recorded`) and the dialog loads the rest when it opens.
 */
type AttendanceDialogProps =
  | { session: { id: string; title: string; attendance: RollRecord[] }; roster: RollStudent[] }
  | { session: { id: string; title: string; recorded: number }; participants: number };

const STATUSES: AttendanceStatus[] = ["PRESENT", "ABSENT", "EXCUSED"];

const initialRecords = (attendance: RollRecord[], roster: RollStudent[]) => {
  const existing = new Map(attendance.map((a) => [a.studentId, a.status]));
  return Object.fromEntries(roster.map((s) => [s.id, existing.get(s.id) ?? "PRESENT"])) as Record<string, AttendanceStatus>;
};

export function AttendanceDialog(props: AttendanceDialogProps) {
  const { session } = props;
  const eager = "roster" in props ? { roster: props.roster, attendance: props.session.attendance } : null;
  const participants = eager ? eager.roster.length : "participants" in props ? props.participants : 0;
  const taken = eager ? eager.attendance.length > 0 : "recorded" in session && session.recorded > 0;

  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [loading, startLoading] = useTransition();
  const [data, setData] = useState<{ roster: RollStudent[]; attendance: RollRecord[] } | null>(eager);
  const [records, setRecords] = useState(() => (eager ? initialRecords(eager.attendance, eager.roster) : {}));
  const roster = data?.roster ?? [];
  const recorded = new Set(data?.attendance.map((a) => a.studentId));
  const unrecorded = roster.filter((s) => !recorded.has(s.id)).length;

  const load = () =>
    startLoading(async () => {
      setData(null);
      const result = await getRollCallAction(session.id);
      if (!result.ok) {
        toast.error(result.error);
        setOpen(false);
        return;
      }
      setData(result.data);
      setRecords(initialRecords(result.data.attendance, result.data.roster));
    });

  const save = () =>
    startTransition(async () => {
      if (!data) return;
      // Only new and changed rows: the request stays small however large the cohort is.
      const changes = rollCallChanges(
        data.attendance,
        Object.entries(records).map(([studentId, status]) => ({ studentId, status })),
      );
      if (changes.length === 0) {
        toast.info("Yoklamada değişiklik yok.");
        setOpen(false);
        return;
      }
      const result = await saveAttendanceAction({ sessionId: session.id, records: changes });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(data.attendance.length > 0 ? `Yoklama güncellendi (${result.data.saved} değişiklik)` : `Yoklama kaydedildi (${result.data.saved} katılımcı)`);
      setOpen(false);
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (next) {
          if (eager) {
            setData(eager);
            setRecords(initialRecords(eager.attendance, eager.roster));
          } else load();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={participants === 0}>
          <ClipboardList aria-hidden /> {taken ? "Yoklamayı düzenle" : "Yoklama al"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Yoklama · {session.title}</DialogTitle>
          <DialogDescription>
            {!taken
              ? "Varsayılan olarak herkes \"Katıldı\" işaretlidir."
              : unrecorded > 0
                ? `Kayıtlı yoklama gösteriliyor. Yoklamada olmayan ${unrecorded} kişi "Katıldı" işaretli.`
                : "Kayıtlı yoklama gösteriliyor. Yalnızca değiştirdiklerin güncellenir."}
          </DialogDescription>
        </DialogHeader>
        {loading || !data ? (
          <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Katılımcılar yükleniyor
          </p>
        ) : roster.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Bu eğitimde kayıtlı katılımcı yok.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {roster.map((student) => (
              <li key={student.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <UserAvatar user={student} className="size-7" />
                  <span className="truncate text-sm">{fullName(student)}</span>
                </span>
                <span role="radiogroup" aria-label={`${fullName(student)} yoklama durumu`} className="inline-flex rounded-md border p-0.5">
                  {STATUSES.map((status) => {
                    const checked = records[student.id] === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => setRecords((prev) => ({ ...prev, [student.id]: status }))}
                        className={cn(
                          "h-7 rounded px-2 text-xs font-medium transition-colors", focusRing,
                          checked
                            ? status === "ABSENT"
                              ? "bg-destructive/10 text-destructive"
                              : status === "EXCUSED"
                                ? "bg-warning/15 text-warning"
                                : "bg-success/12 text-success"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {ATTENDANCE_LABELS[status]}
                      </button>
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Vazgeç
            </Button>
          </DialogClose>
          <Button onClick={save} disabled={pending || loading || !data || roster.length === 0}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Kaydet
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
