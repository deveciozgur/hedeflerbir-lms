import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { formatDateTime } from "@/lib/format";
import type { ManagedAssignment } from "@/modules/learning/application/trainings.queries";
import { deleteAssignmentAction } from "../application/assignment-management.actions";
import { AssignmentFormDialog } from "./assignment-form-dialog";

/** A training's assignments on the admin card, with edit and (until the first submission) delete. */
export function TrainingAssignmentList({ assignments }: { assignments: ManagedAssignment[] }) {
  if (assignments.length === 0) return null;
  return (
    <ul aria-label="Ödevler" className="flex flex-col divide-y divide-border border-y border-border">
      {assignments.map(({ submitted, ...assignment }) => (
        <li key={assignment.id} className="flex items-center gap-1 py-1.5">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm">{assignment.title}</span>
            <span className="text-xs text-muted-foreground">
              Son teslim <span className="font-mono tabular-nums">{formatDateTime(assignment.dueDate)}</span> · <span className="font-mono tabular-nums">{submitted}</span> teslim
            </span>
          </div>
          <AssignmentFormDialog
            assignment={{ ...assignment, hasSubmissions: submitted > 0 }}
            trigger={
              <Button variant="ghost" size="sm">
                <Pencil aria-hidden />
                <span className="sr-only">Ödevi düzenle: {assignment.title}</span>
              </Button>
            }
          />
          {submitted > 0 ? null : (
            <ConfirmActionButton
              variant="ghost"
              label={
                <>
                  <Trash2 aria-hidden />
                  <span className="sr-only">Ödevi sil: {assignment.title}</span>
                </>
              }
              title="Ödev silinsin mi?"
              description={`"${assignment.title}" ve bildirimleri silinecek. Bu işlem geri alınamaz.`}
              confirmLabel="Ödevi sil"
              successMessage="Ödev silindi"
              destructive
              action={deleteAssignmentAction.bind(null, assignment.id)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
