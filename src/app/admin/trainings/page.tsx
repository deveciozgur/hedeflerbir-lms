import type { Metadata } from "next";
import { CalendarDays, ClipboardPlus, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { fullName } from "@/lib/utils";
import { targetValue } from "@/modules/assignments/domain/assignment-access";
import { AssignmentFormDialog } from "@/modules/assignments/ui/assignment-form-dialog";
import { TrainingAssignmentList } from "@/modules/assignments/ui/training-assignment-list";
import { AdminPasswordResetDialog } from "@/modules/administration/ui/admin-password-reset-dialog";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { deleteTrainingAction } from "@/modules/learning/application/training-admin.actions";
import { getAdminTrainings } from "@/modules/learning/application/trainings.queries";
import { trainingTiming } from "@/modules/learning/domain/trainings";
import { AttendanceDialog } from "@/modules/learning/ui/attendance-dialog";
import { TrainingCard } from "@/modules/learning/ui/training-card";
import { TrainingFormDialog } from "@/modules/learning/ui/training-form-dialog";
import { listPeople } from "@/modules/people/application/people.queries";
import { PersonCardGrid } from "@/modules/people/ui/person-card-grid";

export const metadata: Metadata = { title: "Eğitimler" };

export default async function AdminTrainingsPage() {
  await getViewer("ADMIN");
  const [trainings, instructors] = await Promise.all([getAdminTrainings(), listPeople("INSTRUCTOR")]);
  const options = { instructors };

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Eğitimler"
        description={`${trainings.length} canlı eğitim. Yoklamayı eğitim kartından alabilirsin; katılanlar eğitimin rozetini kazanır.`}
        actions={
          <TrainingFormDialog
            {...options}
            trigger={
              <Button disabled={instructors.length === 0}>
                <Plus aria-hidden /> Yeni eğitim
              </Button>
            }
          />
        }
      />

      {trainings.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Henüz eğitim yok" description={instructors.length === 0 ? "Önce Kullanıcılar sayfasından bir eğitmen hesabı oluşturun." : "İlk canlı eğitimi ekleyerek takvimi oluştur."} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {trainings.map((training) => {
            const started = trainingTiming(training.scheduleDate, training.durationMinutes) !== "upcoming";
            return (
              <li key={training.id}>
                <TrainingCard
                  training={training}
                  footer={
                    <div className="flex flex-col gap-3">
                      <p className="text-xs text-muted-foreground">
                        {training.programTitle} ·{" "}
                        {training.rollTaken ? (
                          <span className="font-mono tabular-nums">
                            {training.present}/{training.recorded} katıldı
                          </span>
                        ) : started ? (
                          <span className="text-warning">Yoklama alınmadı</span>
                        ) : (
                          `${training.enrolled} kayıtlı katılımcı`
                        )}
                      </p>
                      <TrainingAssignmentList assignments={training.assignments} />
                      <div className="flex flex-wrap items-center gap-1">
                        {training.meetingUrl ? (
                          <Button asChild variant="ghost" size="sm">
                            <a href={training.meetingUrl} target="_blank" rel="noopener noreferrer">
                              <ExternalLink aria-hidden /> Bağlantı
                            </a>
                          </Button>
                        ) : null}
                        {started ? <AttendanceDialog session={training} participants={training.enrolled} /> : null}
                        <AssignmentFormDialog
                          targets={[{ value: targetValue({ kind: "training", id: training.id }), label: training.title, group: "Canlı eğitimler" }]}
                          trigger={
                            <Button variant="ghost" size="sm">
                              <ClipboardPlus aria-hidden /> Ödev ekle
                            </Button>
                          }
                        />
                        <TrainingFormDialog
                          {...options}
                          training={training}
                          trigger={
                            <Button variant="ghost" size="sm">
                              <Pencil aria-hidden /> Düzenle
                            </Button>
                          }
                        />
                        <ConfirmActionButton
                          variant="ghost"
                          label={
                            <>
                              <Trash2 aria-hidden />
                              <span className="sr-only">{training.title} eğitimini sil</span>
                            </>
                          }
                          title="Eğitim silinsin mi?"
                          description={`"${training.title}"${training.assignments.length > 0 ? ` ve ${training.assignments.length} ödevi` : ""} silinecek. Yoklaması alınmış ya da ödev teslimi olan eğitimler silinemez; onları düzenleyebilirsin.`}
                          confirmLabel="Eğitimi sil"
                          successMessage="Eğitim silindi"
                          destructive
                          action={deleteTrainingAction.bind(null, training.id)}
                        />
                      </div>
                    </div>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="instructors-heading" className="flex flex-col gap-4">
        <h2 id="instructors-heading" className="text-sm font-semibold tracking-tight">
          Eğitmenler
        </h2>
        <PersonCardGrid
          people={instructors}
          canMessage
          emptyTitle="Henüz eğitmen yok"
          emptyDescription="Kullanıcılar sayfasından eğitmen hesabı oluşturabilirsin."
          details={Object.fromEntries(
            instructors.map((i) => [
              i.id,
              <section key={i.id} aria-label="Yönetici işlemleri" className="flex items-center justify-between gap-3 border-t border-border pt-5">
                <p className="text-sm text-muted-foreground">Giriş sorunu mu var?</p>
                <AdminPasswordResetDialog userId={i.id} userName={fullName(i)} role="INSTRUCTOR" variant="outline" />
              </section>,
            ]),
          )}
        />
      </section>
    </div>
  );
}
