"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn, focusRingPopover } from "@/lib/utils";
import { createAssignmentAction, updateAssignmentAction } from "../application/assignment-management.actions";
import type { AssignmentTargetOption } from "../application/instructor-assignments.queries";
import { FILE_TYPE_OPTIONS } from "../domain/file-policy";
import { assignmentInputSchema } from "../domain/schemas";

/** The form edits a local datetime string; it is converted to an ISO instant on submit. */
const formSchema = assignmentInputSchema.extend({
  dueDate: z.string().min(1, { error: "Bir teslim tarihi seçin." }),
});
type FormValues = z.infer<typeof formSchema>;

/** Date → value for <input type="datetime-local"> in the browser's zone. */
const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export interface EditableAssignment {
  id: string;
  title: string;
  description: string;
  dueDate: Date;
  maxScore: number;
  acceptedFileTypes: string[];
  /** Someone has submitted: max score and file types can't change any more. */
  hasSubmissions: boolean;
}

interface AssignmentFormDialogProps {
  trigger: ReactNode;
  /** Edit this assignment; without it the dialog creates one. */
  assignment?: EditableAssignment;
  /** Trainings and courses to choose from. A single one is preselected; several ask for a choice. */
  targets?: AssignmentTargetOption[];
  /** Open the grading desk of the new assignment (instructor); otherwise stay on the page. */
  openAfterCreate?: boolean;
}

const EDIT_TARGET = "edit";

const defaultsFor = (assignment: EditableAssignment | undefined, targets: AssignmentTargetOption[]): FormValues => ({
  target: assignment ? EDIT_TARGET : targets.length === 1 ? targets[0]!.value : "",
  title: assignment?.title ?? "",
  description: assignment?.description ?? "",
  dueDate: assignment ? toLocalInput(assignment.dueDate) : "",
  maxScore: assignment?.maxScore ?? 100,
  acceptedFileTypes: assignment?.acceptedFileTypes ?? [],
});

export function AssignmentFormDialog({ trigger, assignment, targets = [], openAfterCreate = false }: AssignmentFormDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const locked = assignment?.hasSubmissions ?? false;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaultsFor(assignment, targets) });

  const onOpenChange = (next: boolean) => {
    if (pending) return;
    if (next) reset(defaultsFor(assignment, targets)); // the props may be newer than the last opening
    setOpen(next);
  };

  const onSubmit = handleSubmit(({ target, ...values }) => {
    startTransition(async () => {
      const fields = { ...values, dueDate: new Date(values.dueDate).toISOString() };
      const result = assignment ? await updateAssignmentAction(assignment.id, fields) : await createAssignmentAction({ ...fields, target });
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) setError(field as keyof FormValues, { message: messages[0] });
        }
        toast.error(result.error);
        return;
      }
      if (assignment) toast.success("Ödev güncellendi");
      else toast.success("Ödev yayınlandı", { description: "Kayıtlı katılımcılara bildirim gönderildi." });
      setOpen(false);
      if (openAfterCreate && result.data) router.push(`/instructor/assignments/${result.data.id}`);
    });
  });

  const describedBy = (field: keyof FormValues) => (errors[field] ? `${field}-message` : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{assignment ? "Ödevi düzenle" : "Yeni ödev tanımla"}</DialogTitle>
          <DialogDescription>
            {!assignment
              ? "Ödev, eğitime kayıtlı tüm aktif katılımcılara uygulama içinde bildirilir."
              : locked
                ? "Bu ödeve teslim yapıldı; azami puan ve dosya türleri artık değiştirilemez."
                : "Değişiklik katılımcılara ayrıca bildirilmez."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {assignment ? null : targets.length === 1 ? (
            <p className="text-sm">
              <span className="text-muted-foreground">Eğitim:</span> {targets[0]!.label}
            </p>
          ) : (
            <FormField id="target" label="Eğitim" error={errors.target?.message}>
              <NativeSelect id="target" aria-invalid={Boolean(errors.target)} aria-describedby={describedBy("target")} {...register("target")}>
                <option value="">Eğitim seçin</option>
                {(["Canlı eğitimler", "Kurslar"] as const).map((group) => {
                  const options = targets.filter((t) => t.group === group);
                  return options.length > 0 ? (
                    <optgroup key={group} label={group}>
                      {options.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
              </NativeSelect>
            </FormField>
          )}
          <FormField id="title" label="Başlık" error={errors.title?.message}>
            <Input id="title" aria-invalid={Boolean(errors.title)} aria-describedby={describedBy("title")} {...register("title")} />
          </FormField>
          <FormField id="description" label="Açıklama" error={errors.description?.message}>
            <Textarea
              id="description"
              rows={5}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy("description")}
              {...register("description")}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
            <FormField id="dueDate" label="Teslim tarihi" error={errors.dueDate?.message}>
              <Input
                id="dueDate"
                type="datetime-local"
                aria-invalid={Boolean(errors.dueDate)}
                aria-describedby={describedBy("dueDate")}
                {...register("dueDate")}
              />
            </FormField>
            <FormField id="maxScore" label="Maks. puan" error={errors.maxScore?.message}>
              <Input
                id="maxScore"
                type="number"
                min={1}
                max={1000}
                readOnly={locked}
                inputMode="numeric"
                aria-invalid={Boolean(errors.maxScore)}
                aria-describedby={describedBy("maxScore")}
                {...register("maxScore", { valueAsNumber: true })}
              />
            </FormField>
          </div>
          <Controller
            control={control}
            name="acceptedFileTypes"
            render={({ field }) => (
              <fieldset disabled={locked} className="flex flex-col gap-2 disabled:opacity-60">
                <legend className="text-sm font-medium">Kabul edilen dosya türleri</legend>
                <p className="text-xs text-muted-foreground">
                  {field.value.length === 0 ? "Hiçbiri seçilmezse desteklenen tüm türler kabul edilir." : `${field.value.length} tür seçildi.`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {FILE_TYPE_OPTIONS.map((type) => {
                    const selected = field.value.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => field.onChange(selected ? field.value.filter((t) => t !== type) : [...field.value, type])}
                        className={cn(
                          "h-7 rounded-full border px-2.5 font-mono text-xs transition-colors", focusRingPopover,
                          selected ? "border-brand/60 bg-brand/10 text-foreground" : "border-border text-muted-foreground hover:bg-accent",
                        )}
                      >
                        {/* not CSS uppercase: on a Turkish page it turns "zip" into "ZİP" */}
                        {type.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
          />
          <DialogFooter className="mt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Vazgeç
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {assignment ? "Kaydet" : "Yayınla"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
