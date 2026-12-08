import type { Metadata } from "next";
import Link from "next/link";
import { demoCredentialsFor } from "@/modules/identity/application/demo-login";
import { LoginForm } from "@/modules/identity/ui/login-form";
import { ForgotPasswordLink, ResetSuccessNotice, SuspendedNotice } from "@/modules/identity/ui/login-notices";
import { cn, focusRing } from "@/lib/utils";

export const metadata: Metadata = { title: "Giriş" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; reset?: string; suspended?: string }> }) {
  const { callbackUrl, reset, suspended } = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tekrar hoş geldin</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Katılımcı hesabınla giriş yap.</p>
      </div>
      <SuspendedNotice show={suspended === "1"} />
      <ResetSuccessNotice show={reset === "success"} />
      <div className="flex flex-col gap-3">
        <LoginForm portal="student" callbackUrl={callbackUrl} demoAccounts={demoCredentialsFor("student")} />
        <ForgotPasswordLink />
      </div>
      <p className="text-sm text-muted-foreground">
        Eğitmen veya mentor musun?{" "}
        <Link href="/expert-login" className={cn("rounded-sm font-medium text-foreground underline-offset-4 hover:underline", focusRing)}>
          Uzman girişi
        </Link>
      </p>
    </div>
  );
}
