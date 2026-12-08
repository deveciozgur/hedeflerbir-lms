import Link from "next/link";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { cn, focusRing } from "@/lib/utils";

/** Success banner shown after a password reset redirects to a login page. */
export function ResetSuccessNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="status" className="flex gap-2 rounded-lg border border-success/30 bg-success/8 p-3 text-sm">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.
    </div>
  );
}

/** Shown when the guards ended a session because an admin suspended the account. */
export function SuspendedNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/8 p-3 text-sm">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      Hesabın askıya alındığı için oturumun kapatıldı. Bir hata olduğunu düşünüyorsan program yöneticisiyle iletişime geç.
    </div>
  );
}

/** Carries the portal so "Girişe dön" leads instructors and mentors back to /expert-login. */
export function ForgotPasswordLink({ portal = "student" }: { portal?: "student" | "expert" }) {
  return (
    <Link
      href={portal === "expert" ? "/forgot-password?portal=expert" : "/forgot-password"}
      className={cn("w-fit rounded-md text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline", focusRing)}
    >
      Şifremi unuttum
    </Link>
  );
}
