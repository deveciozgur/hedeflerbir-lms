import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { formatDateTime } from "@/lib/format";
import { DATASETS, type DatasetId } from "@/modules/administration/domain/export-datasets";
import { getViewer } from "@/modules/identity/application/viewer.queries";
import { AUDIT_PAGE_SIZE, failedLoginsLastDay, listAuditLogs } from "@/modules/administration/application/audit.queries";
import { TICKET_STATUS_LABELS, type TicketStatus } from "@/modules/administration/domain/support";
import { AUDIT_ACTIONS, AUDIT_FILTERS, auditTone, isAuditAction, type AuditFilter } from "@/modules/administration/domain/audit";

export const metadata: Metadata = { title: "Denetim Kayıtları" };

const REASON_LABELS: Record<string, string> = {
  unknown_email: "kayıtlı olmayan e-posta",
  wrong_password: "hatalı şifre",
  inactive_account: "askıdaki hesap",
  portal_mismatch: "yanlış giriş kapısı",
  no_password: "şifre henüz belirlenmemiş",
};

/** One-line human summary of the event's metadata. */
function describe(action: string, metadata: Record<string, unknown>): string | null {
  const str = (key: string) => (typeof metadata[key] === "string" || typeof metadata[key] === "number" ? String(metadata[key]) : null);
  const team = [metadata.leftTeamId ? "ekipten çıkarıldı" : null, metadata.representativeCleared ? "ekip temsilciliği kaldırıldı" : null].filter(Boolean).join(", ");
  switch (action) {
    case "auth.login_failed":
      return REASON_LABELS[str("reason") ?? ""] ?? null;
    case "auth.login_locked":
      return str("by") === "ip" ? "IP adresi 15 dakika kilitlendi" : str("by") === "password_change" ? "profilden şifre değiştirme 15 dakika kilitlendi" : str("by") === "reset_request" ? "şifre sıfırlama istekleri 15 dakika durduruldu" : "e-posta 15 dakika kilitlendi";
    case "user.role_changed":
      return [`${str("from")} → ${str("to")}`, team].filter(Boolean).join(" · ");
    case "user.deactivated":
      return team || null;
    case "user.created":
      return [str("email"), str("role")].filter(Boolean).join(" · ") || null;
    case "user.data_downloaded":
      return `${str("files") ?? 0} dosya`;
    case "user.data_erased":
      return `${str("files") ?? 0} dosya, ${str("messages") ?? 0} mesaj silindi`;
    case "user.invite_email_failed":
      return [str("email"), str("reason")].filter(Boolean).join(" · ") || null;
    case "user.imported":
      return `${str("created") ?? 0} oluşturuldu, ${str("skippedExisting") ?? 0} atlandı`;
    case "curriculum.module_deleted":
    case "curriculum.lesson_deleted":
    case "training.created":
    case "training.updated":
    case "training.deleted":
    case "assignment.updated":
    case "assignment.deleted":
      return str("title");
    case "attendance.saved":
      return [`${str("present") ?? 0} katıldı`, `${str("absent") ?? 0} katılmadı`, str("excused") && str("excused") !== "0" ? `${str("excused")} mazeretli` : null].filter(Boolean).join(", ");
    case "assignment.created":
      return [str("title"), str("notified") ? `${str("notified")} öğrenciye bildirildi` : null].filter(Boolean).join(" · ") || null;
    case "announcement.published":
      return [
        str("title"),
        str("scope") === "course" ? "eğitim duyurusu" : "platform duyurusu",
        str("priority") === "HIGH" ? "önemli" : null,
        `${str("recipients") ?? 0} kişiye bildirim`,
      ]
        .filter(Boolean)
        .join(" · ");
    case "export.downloaded":
      return [DATASETS[str("dataset") as DatasetId]?.label ?? str("dataset"), str("format")?.toUpperCase(), `${str("rows") ?? 0} satır`].filter(Boolean).join(" · ");
    case "message.thread_viewed_by_admin":
      return "Tüm platform görünümünden";
    case "support.status_changed": {
      const label = (key: string) => TICKET_STATUS_LABELS[str(key) as TicketStatus] ?? str(key);
      return [str("subject"), `${label("from")} → ${label("to")}`].filter(Boolean).join(" · ");
    }
    case "submission.graded":
      return [str("assignment"), str("decision") === "GRADED" ? `puan ${str("score") ?? "-"}` : "revizyon istendi"].filter(Boolean).join(" · ");
    case "appointment.scheduled":
    case "appointment.approved":
    case "appointment.cancelled":
    case "appointment.completed": {
      const start = str("startTime");
      const parts = [
        str("team"),
        start ? formatDateTime(new Date(start)) : null,
        action === "appointment.cancelled" && str("from") === "PENDING" ? "onay beklerken" : null,
        action === "appointment.completed" && str("attendees") ? `${str("attendees")} katılımcı` : null,
      ];
      return parts.filter(Boolean).join(" · ") || null;
    }
    default:
      return null;
  }
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ filter?: string; page?: string }> }) {
  const [query] = await Promise.all([searchParams, getViewer("ADMIN")]);
  const filter = (AUDIT_FILTERS.some((f) => f.value === query.filter) ? query.filter : "all") as AuditFilter;
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const [{ rows, total }, failedLogins] = await Promise.all([listAuditLogs(filter, page), failedLoginsLastDay()]);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const href = (next: { filter?: AuditFilter; page?: number }) => {
    const params = new URLSearchParams();
    const f = next.filter ?? filter;
    if (f !== "all") params.set("filter", f);
    if ((next.page ?? 1) > 1) params.set("page", String(next.page));
    const qs = params.toString();
    return `/admin/audit${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Denetim Kayıtları"
        description={`Girişler, hesap değişiklikleri, eğitim ve yoklama, notlar, mentorluk seansları ve silme işlemleri. Son 24 saatte ${failedLogins} başarısız giriş denemesi.`}
      />
      <SegmentedLinks label="Kayıt türü" value={filter} options={AUDIT_FILTERS.map((f) => ({ value: f.value, label: f.label, href: href({ filter: f.value }) }))} />

      {rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Kayıt yok" description="Bu filtreyle eşleşen bir denetim kaydı bulunmuyor." />
      ) : (
        <Card className="gap-0 overflow-x-auto py-0">
          <table className="w-full min-w-[46rem] text-sm">
            <caption className="sr-only">Denetim kayıtları</caption>
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Zaman</th>
                <th scope="col" className="px-3 py-3 font-medium">Olay</th>
                <th scope="col" className="px-3 py-3 font-medium">Kişi</th>
                <th scope="col" className="px-5 py-3 font-medium">Ayrıntı</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-5 py-3 font-mono text-xs whitespace-nowrap text-muted-foreground tabular-nums">{formatDateTime(row.createdAt)}</td>
                  <td className="px-3 py-3">
                    <Badge variant={auditTone(row.action)}>{isAuditAction(row.action) ? AUDIT_ACTIONS[row.action] : row.action}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <span className="block truncate font-medium">{row.actorName ?? "Anonim"}</span>
                    {row.actorEmail ? <span className="block truncate text-xs text-muted-foreground">{row.actorEmail}</span> : null}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{describe(row.action, row.metadata) ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {pages > 1 ? (
        <nav aria-label="Sayfalama" className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Sayfa <span className="font-mono tabular-nums">{page}</span>/<span className="font-mono tabular-nums">{pages}</span> · {total} kayıt
          </p>
          <div className="flex gap-2">
            {page > 1 ? (
              <Button asChild variant="outline" size="sm">
                <Link href={href({ page: page - 1 })}>
                  <ChevronLeft aria-hidden /> Önceki
                </Link>
              </Button>
            ) : null}
            {page < pages ? (
              <Button asChild variant="outline" size="sm">
                <Link href={href({ page: page + 1 })}>
                  Sonraki <ChevronRight aria-hidden />
                </Link>
              </Button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
