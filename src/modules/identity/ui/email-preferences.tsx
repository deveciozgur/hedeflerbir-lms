"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { setEmailRemindersAction } from "../application/profile.actions";

/** Participant's opt-out for e-mailed assignment reminders; the in-app notification always stays. */
export function EmailPreferences({ emailReminders }: { emailReminders: boolean }) {
  const [enabled, setEnabled] = useState(emailReminders);
  const [pending, startTransition] = useTransition();

  const toggle = (next: boolean) => {
    setEnabled(next);
    startTransition(async () => {
      const result = await setEmailRemindersAction(next);
      if (result.ok) {
        toast.success(next ? "Ödev hatırlatmaları e-postayla da gelecek" : "Ödev hatırlatma e-postaları kapatıldı");
      } else {
        setEnabled(!next);
        toast.error(result.error);
      }
    });
  };

  return (
    <Card id="bildirimler" className="scroll-mt-24">
      <CardHeader>
        <div>
          <CardTitle>E-posta tercihleri</CardTitle>
          <CardDescription>Ödev hatırlatmaları panelde her zaman görünür; buradan yalnızca e-postayı açıp kapatırsın.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-start gap-2.5">
          <input
            id="emailReminders"
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
            checked={enabled}
            disabled={pending}
            onChange={(event) => toggle(event.target.checked)}
          />
          <label htmlFor="emailReminders" className="cursor-pointer text-sm">
            Teslim tarihi yaklaşan ödevler için e-posta hatırlatması al
          </label>
        </div>
      </CardContent>
    </Card>
  );
}
