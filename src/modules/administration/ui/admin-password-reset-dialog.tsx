"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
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
import { MIN_PASSWORD_LENGTH } from "@/modules/identity/domain/password";
import { PORTAL_LOGIN_PATH, portalFor, type Role } from "@/modules/identity/domain/role";
import { resetUserPasswordAction } from "../application/user-admin.actions";
import { generateTemporaryPassword } from "../domain/user-admin";

interface AdminPasswordResetDialogProps {
  userId: string;
  userName: string;
  /** Shown next to the issued password; optional where the caller's read model has no e-mail. */
  email?: string;
  role: Role;
  variant?: ButtonProps["variant"];
}

/** "Şifre Sıfırla": the admin sets (or generates) a temporary password and hands it over; the user must change it after logging in. */
export function AdminPasswordResetDialog({ userId, userName, email, role, variant = "ghost" }: AdminPasswordResetDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const loginPath = PORTAL_LOGIN_PATH[portalFor(role)];

  const close = (next: boolean) => {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setPassword("");
      setError(null);
      setIssued(null);
      setCopied(false);
    }
  };

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await resetUserPasswordAction({ userId, password });
      if (!result.ok) {
        setError(result.fieldErrors?.password?.[0] ?? result.error);
        return;
      }
      setIssued(result.data.temporaryPassword);
      toast.success(`${userName} için geçici şifre atandı`);
    });

  const copy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued);
      setCopied(true);
    } catch {
      toast.error("Kopyalanamadı; şifreyi seçip elle kopyalayın.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm">
          <KeyRound aria-hidden /> Şifre sıfırla
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        {issued ? (
          <>
            <DialogHeader>
              <DialogTitle>Geçici şifre hazır</DialogTitle>
              <DialogDescription>
                Şifreyi {userName} ile güvenli bir kanaldan paylaşın. Bu şifre bir daha gösterilmeyecek; ilk girişte şifresini değiştirmesi hatırlatılır.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4">
              <p className="text-xs text-muted-foreground">
                {email ? `${email} · ` : null}giriş: <span className="font-mono">{loginPath}</span>
              </p>
              <div className="flex items-center gap-2">
                <KeyRound className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <code className="flex-1 font-mono text-base tracking-wider break-all select-all">{issued}</code>
                <Button variant="outline" size="sm" onClick={copy}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                  {copied ? "Kopyalandı" : "Kopyala"}
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => close(false)}>Tamam</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Şifre sıfırlansın mı?</DialogTitle>
              <DialogDescription>
                {userName} için geçici bir şifre belirlenir. Açık oturumları kapanır, bekleyen sıfırlama bağlantıları geçersiz olur.
              </DialogDescription>
            </DialogHeader>
            <form
              noValidate
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              <FormField
                id={`temp-password-${userId}`}
                label="Geçici şifre"
                error={error ?? undefined}
                hint={`En az ${MIN_PASSWORD_LENGTH} karakter, en az bir harf ve bir rakam.`}
              >
                <div className="flex gap-2">
                  <Input
                    id={`temp-password-${userId}`}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Boşsa otomatik oluşur"
                    className="font-mono"
                    aria-invalid={Boolean(error)}
                    aria-describedby={`temp-password-${userId}-message`}
                  />
                  <Button type="button" variant="outline" onClick={() => setPassword(generateTemporaryPassword())}>
                    <RefreshCw aria-hidden /> Rastgele oluştur
                  </Button>
                </div>
              </FormField>
              <DialogFooter className="mt-2">
                <DialogClose asChild>
                  <Button type="button" variant="outline" disabled={pending}>
                    Vazgeç
                  </Button>
                </DialogClose>
                <Button type="submit" disabled={pending}>
                  {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Şifreyi sıfırla
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
