"use client";

import { useOptimistic, useTransition } from "react";
import { Award, Check } from "lucide-react";
import { toast } from "sonner";
import { cn, focusRingPopover } from "@/lib/utils";
import { BADGES } from "@/modules/engagement/domain/badges";
import { setUserActiveAction } from "../application/user-admin.actions";
import { AdminPasswordResetDialog } from "./admin-password-reset-dialog";
import { PersonDataControls } from "./person-data-controls";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { setBadgeAction } from "@/modules/people/application/teams.actions";

interface ParticipantAdminPanelProps {
  userId: string;
  name: string;
  surname: string;
  email: string;
  badgeCodes: string[];
  isActive: boolean;
}

/** Admin controls inside a participant's detail modal: password reset, suspension, personal data requests, manual badge awards (teams are managed on /admin/teams). */
export function ParticipantAdminPanel({ userId, name, surname, email, badgeCodes, isActive }: ParticipantAdminPanelProps) {
  const [pending, startTransition] = useTransition();
  const [held, toggleOptimistic] = useOptimistic(new Set(badgeCodes), (current: Set<string>, code: string) => {
    const next = new Set(current);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    return next;
  });

  const toggleBadge = (code: string) =>
    startTransition(async () => {
      const awarded = !held.has(code);
      toggleOptimistic(code);
      const result = await setBadgeAction({ userId, code, awarded });
      if (!result.ok) toast.error(result.error);
    });

  return (
    <section aria-label="Yönetici işlemleri" className="flex flex-col gap-4 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
        <p className="text-sm">
          <span className="font-medium">Hesap</span> <span className="text-muted-foreground">· {isActive ? "aktif" : "askıda"}</span>
        </p>
        <span className="flex flex-wrap justify-end gap-2">
          <AdminPasswordResetDialog userId={userId} userName={`${name} ${surname}`} email={email} role="STUDENT" variant="outline" />
          {isActive ? (
            <ConfirmActionButton
              variant="outline"
              label="Askıya al"
              title="Katılımcı askıya alınsın mı?"
              description="Hesap girişe kapanır ve açık oturumlar kapatılır. Askıda sekmesinden yeniden etkinleştirebilirsin."
              confirmLabel="Askıya al"
              successMessage="Hesap askıya alındı"
              destructive
              action={setUserActiveAction.bind(null, { userId, active: false })}
            />
          ) : (
            <ConfirmActionButton
              variant="outline"
              label="Etkinleştir"
              title="Hesap yeniden etkinleştirilsin mi?"
              description="Katılımcı şifresiyle yeniden giriş yapabilir."
              confirmLabel="Etkinleştir"
              successMessage="Hesap etkinleştirildi"
              action={setUserActiveAction.bind(null, { userId, active: true })}
            />
          )}
        </span>
      </div>
      <PersonDataControls userId={userId} name={name} surname={surname} isActive={isActive} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 flex items-center gap-1.5 text-sm font-medium">
          <Award className="size-4 text-muted-foreground" aria-hidden /> Rozetler
        </legend>
        <p className="text-xs text-muted-foreground">Çoğu rozet yoklama ve tamamlanan seanslarla otomatik gelir; buradan elle de verebilirsin.</p>
        <div className="flex flex-wrap gap-1.5">
          {BADGES.map((badge) => {
            const on = held.has(badge.code);
            return (
              <button
                key={badge.code}
                type="button"
                aria-pressed={on}
                disabled={pending}
                onClick={() => toggleBadge(badge.code)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-colors disabled:opacity-60", focusRingPopover,
                  on ? "border-brand/50 bg-brand/10 text-brand-soft" : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                {on ? <Check className="size-3" aria-hidden /> : null}
                {badge.name}
              </button>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}
