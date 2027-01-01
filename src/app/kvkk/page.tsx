import type { Metadata } from "next";
import { Brand } from "@/components/layout/brand";
import { surfaceClass } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { KVKK_NOTICE } from "@/modules/identity/domain/kvkk";
import { KvkkNoticeBody } from "@/modules/identity/ui/kvkk-notice-body";

export const metadata: Metadata = { title: "KVKK Aydınlatma Metni", robots: { index: false } };

/**
 * The KVKK notice as a page of its own: linked from the user menu and from invitation e-mails. Public (outside
 * every RBAC area), because an invited person reads it before their first login.
 */
export default function KvkkPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center gap-10 bg-background px-4 py-12">
      <Brand href="/" />
      <main className={cn(surfaceClass, "flex w-full max-w-2xl flex-col gap-5 p-8 text-sm leading-relaxed")}>
        <header className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">Kişisel Verilerin Korunması ve İşlenmesi Genel Aydınlatma Metni</h1>
          <p className="text-muted-foreground">HedeflerBir, 6698 sayılı KVKK kapsamında · Metin tarihi: {KVKK_NOTICE.label}</p>
        </header>
        <KvkkNoticeBody headingLevel="h2" />
      </main>
    </div>
  );
}
