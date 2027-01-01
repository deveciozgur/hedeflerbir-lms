"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { changePasswordSchema, MIN_PASSWORD_LENGTH, type ChangePasswordInput } from "../domain/password";

const EMPTY: ChangePasswordInput = { currentPassword: "", newPassword: "", confirmPassword: "" };

export function PasswordForm() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  // The first-login dialog links to `#sifre`; the profile streams in after navigation, so scroll here once mounted.
  useEffect(() => {
    if (window.location.hash === "#sifre") document.getElementById("sifre")?.scrollIntoView({ block: "start" });
  }, []);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema), defaultValues: EMPTY });

  const onSubmit = handleSubmit((values) =>
    startTransition(async () => {
      // A route handler, not a server action: see src/app/api/account/password/route.ts.
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      }).catch(() => null);
      const result: ActionResult<{ signedOut: boolean }> = (await response?.json().catch(() => null)) ?? {
        ok: false,
        error: "Bağlantı kurulamadı. Tekrar deneyin.",
      };
      if (!result.ok) {
        for (const [field, messages] of Object.entries(result.fieldErrors ?? {})) {
          if (messages?.[0]) setError(field as keyof ChangePasswordInput, { message: messages[0] });
        }
        toast.error(result.error);
        return;
      }
      reset(EMPTY);
      if (result.data.signedOut) {
        toast.success("Şifren güncellendi. Yeni şifrenle tekrar giriş yap.");
        // A full navigation on purpose: /logout is a route handler that clears the rejected session cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/logout");
        return;
      }
      toast.success("Şifren güncellendi");
      router.refresh(); // new token: drops the shell's first-login password reminder
    }),
  );

  const field = (name: keyof ChangePasswordInput, label: string, autoComplete: string, hint?: string) => (
    <FormField id={name} label={label} error={errors[name]?.message} hint={hint}>
      <Input
        id={name}
        type="password"
        autoComplete={autoComplete}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={errors[name] || hint ? `${name}-message` : undefined}
        {...register(name)}
      />
    </FormField>
  );

  return (
    <Card id="sifre" className="scroll-mt-24">
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-muted-foreground" aria-hidden /> Şifre
          </CardTitle>
          <CardDescription>Yönetici tarafından verilen geçici şifreni ilk girişte değiştir.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {field("currentPassword", "Mevcut şifre", "current-password")}
          {field("newPassword", "Yeni şifre", "new-password", `En az ${MIN_PASSWORD_LENGTH} karakter, harf ve rakam içermeli.`)}
          {field("confirmPassword", "Yeni şifre (tekrar)", "new-password")}
          <Button type="submit" variant="outline" disabled={pending} className="self-start">
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Şifreyi güncelle
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
