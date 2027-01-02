import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Pencil, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { formatDateTime } from "@/lib/format";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { getGradingWorkspace } from "@/modules/assignments/application/instructor-assignments.queries";
import { deleteAssignmentAction } from "@/modules/assignments/application/assignment-management.actions";
import { AssignmentFormDialog } from "@/modules/assignments/ui/assignment-form-dialog";
import { GradingWorkspace } from "@/modules/assignments/ui/grading-workspace";
import { cn, focusRing } from "@/lib/utils";

export const metadata: Metadata = { title: "Puanlama" };

export default async function GradingPage({ params }: { params: Promise<{ assignmentId: string }> }) {
  const [{ assignmentId }, viewer] = await Promise.all([params, getViewer("INSTRUCTOR")]);
  const workspace = await getGradingWorkspace(viewer.id, assignmentId);
  const awaiting = workspace.roster.filter((e) => e.submission?.status === "SUBMITTED").length;

  const hasSubmissions = workspace.roster.some((e) => e.submission !== null);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Link
          href="/instructor/assignments"
          className={cn("inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground", focusRing)}
        >
          <ArrowLeft className="size-4" aria-hidden /> Ödevler
        </Link>
        <header className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{workspace.courseTitle}</p>
          <h1 className="text-lg font-semibold tracking-tight text-balance">{workspace.title}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden />
              <time dateTime={workspace.dueDate.toISOString()}>{formatDateTime(workspace.dueDate)}</time>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy className="size-4" aria-hidden /> {workspace.maxScore} puan
            </span>
            <span>{awaiting > 0 ? `${awaiting} teslim değerlendirme bekliyor` : "Bekleyen teslim yok"}</span>
          </div>
          <p className="max-w-prose text-sm leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">{workspace.description}</p>
          <div className="flex flex-wrap items-center gap-2">
            <AssignmentFormDialog
              assignment={{
                id: workspace.id,
                title: workspace.title,
                description: workspace.description,
                dueDate: workspace.dueDate,
                maxScore: workspace.maxScore,
                acceptedFileTypes: workspace.acceptedFileTypes,
                hasSubmissions,
              }}
              trigger={
                <Button variant="outline" size="sm">
                  <Pencil aria-hidden /> Düzenle
                </Button>
              }
            />
            {hasSubmissions ? null : (
              <ConfirmActionButton
                label={
                  <>
                    <Trash2 aria-hidden /> Sil
                  </>
                }
                title="Ödev silinsin mi?"
                description={`"${workspace.title}" ve bildirimleri silinecek. Bu işlem geri alınamaz.`}
                confirmLabel="Ödevi sil"
                successMessage="Ödev silindi"
                destructive
                redirectTo="/instructor/assignments"
                action={deleteAssignmentAction.bind(null, workspace.id)}
              />
            )}
          </div>
        </header>
      </div>
      <GradingWorkspace maxScore={workspace.maxScore} roster={workspace.roster} />
    </div>
  );
}
