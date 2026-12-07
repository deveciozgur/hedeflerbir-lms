/** Audit trail vocabulary. Stored as plain strings so new events need no migration. */
export const AUDIT_ACTIONS = {
  "auth.login_success": "Başarılı giriş",
  "auth.login_failed": "Başarısız giriş",
  "auth.login_locked": "Giriş geçici olarak kilitlendi",
  "auth.password_reset": "Şifre sıfırlandı",
  "auth.password_reset_requested": "Şifre sıfırlama bağlantısı istendi",
  "auth.password_reset_email_failed": "Sıfırlama e-postası gönderilemedi",
  "user.created": "Kullanıcı oluşturuldu",
  "user.imported": "Toplu kullanıcı içe aktarımı",
  "user.role_changed": "Rol değiştirildi",
  "user.activated": "Hesap etkinleştirildi",
  "user.deactivated": "Hesap askıya alındı",
  "user.password_reset_by_admin": "Yönetici geçici şifre atadı",
  "enrollment.removed": "Kayıt silindi",
  "curriculum.module_deleted": "Bölüm silindi",
  "curriculum.lesson_deleted": "Ders silindi",
  "training.deleted": "Canlı eğitim silindi",
  "badge.awarded": "Rozet verildi",
  "badge.revoked": "Rozet geri alındı",
  "team.changed": "Takım güncellendi",
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export const isAuditAction = (value: string): value is AuditAction => value in AUDIT_ACTIONS;

/** Filter groups on the audit page. */
export const AUDIT_FILTERS = [
  { value: "all", label: "Tümü", prefix: "" },
  { value: "auth", label: "Giriş", prefix: "auth." },
  { value: "user", label: "Kullanıcı", prefix: "user." },
  { value: "deletion", label: "Silme", prefix: "" },
] as const;
export type AuditFilter = (typeof AUDIT_FILTERS)[number]["value"];

export const DELETION_ACTIONS: AuditAction[] = ["enrollment.removed", "curriculum.module_deleted", "curriculum.lesson_deleted", "training.deleted"];

/** Severity drives the row badge colour. */
export function auditTone(action: string): "destructive" | "warning" | "success" | "outline" {
  if (action === "auth.login_failed" || action === "auth.login_locked" || action === "auth.password_reset_email_failed") return "destructive";
  if (DELETION_ACTIONS.includes(action as AuditAction) || action === "user.deactivated" || action === "user.role_changed" || action === "user.password_reset_by_admin") {
    return "warning";
  }
  if (action === "auth.login_success" || action === "user.activated") return "success";
  return "outline";
}
