import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RESET_TOKEN_TTL_MINUTES } from "@/modules/identity/domain/password-reset";
import { PORTAL_LOGIN_PATH } from "@/modules/identity/domain/role";
import { ForgotPasswordForm } from "@/modules/identity/ui/password-reset-forms";
import { cn, focusRing } from "@/lib/utils";

export const metadata: Metadata = { title: "Şifremi Unuttum" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const { portal } = await searchParams;
  const loginPath = PORTAL_LOGIN_PATH[portal === "expert" ? "expert" : "student"];
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Şifreni mi unuttun?</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Hesabına kayıtlı e-postayı gir; {RESET_TOKEN_TTL_MINUTES} dakika geçerli bir sıfırlama bağlantısı gönderelim.
        </p>
      </div>
      <ForgotPasswordForm />
      <Link
        href={loginPath}
        className={cn("inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground hover:text-foreground", focusRing)}
      >
        <ArrowLeft className="size-4" aria-hidden /> Girişe dön
      </Link>
    </div>
  );
}
