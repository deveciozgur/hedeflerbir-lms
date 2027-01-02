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
  "user.invite_email_failed": "Davet e-postası gönderilemedi",
  "user.role_changed": "Rol değiştirildi",
  "user.activated": "Hesap etkinleştirildi",
  "user.deactivated": "Hesap askıya alındı",
  "user.password_reset_by_admin": "Yönetici geçici şifre atadı",
  "user.email_reminders_changed": "E-posta hatırlatma tercihi değişti",
  "user.data_downloaded": "Kişinin verisi indirildi",
  "user.data_erased": "Kişinin verisi silindi",
  "enrollment.removed": "Kayıt silindi",
  "curriculum.module_deleted": "Bölüm silindi",
  "curriculum.lesson_deleted": "Ders silindi",
  "training.created": "Canlı eğitim oluşturuldu",
  "training.updated": "Canlı eğitim güncellendi",
  "training.deleted": "Canlı eğitim silindi",
  "attendance.saved": "Yoklama kaydedildi",
  "submission.graded": "Teslim değerlendirildi",
  "appointment.scheduled": "Mentorluk seansı planlandı",
  "appointment.approved": "Mentorluk seansı onaylandı",
  "appointment.cancelled": "Mentorluk seansı iptal edildi",
  "appointment.completed": "Mentorluk seansı tamamlandı",
  "auth.password_changed": "Şifre değiştirildi",
  "badge.awarded": "Rozet verildi",
  "badge.revoked": "Rozet geri alındı",
  "team.changed": "Takım güncellendi",
  "assignment.created": "Ödev oluşturuldu",
  "assignment.updated": "Ödev güncellendi",
  "assignment.deleted": "Ödev silindi",
  "announcement.published": "Duyuru yayınlandı",
  "support.status_changed": "Destek talebi durumu değişti",
  "message.thread_viewed_by_admin": "Yönetici bir yazışmayı görüntüledi",
  "export.downloaded": "Rapor dışa aktarıldı",
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export const isAuditAction = (value: string): value is AuditAction => value in AUDIT_ACTIONS;

/** Filter groups on the audit page. */
export const AUDIT_FILTERS = [
  { value: "all", label: "Tümü", prefix: "" },
  { value: "auth", label: "Giriş", prefix: "auth." },
  { value: "user", label: "Kullanıcı", prefix: "user." },
  { value: "learning", label: "Eğitim", prefix: "" },
  { value: "mentoring", label: "Mentorluk", prefix: "appointment." },
  { value: "deletion", label: "Silme", prefix: "" },
] as const;
export type AuditFilter = (typeof AUDIT_FILTERS)[number]["value"];

/** Trainings, roll calls and grading: what completion %, badges and reports are built on. */
export const LEARNING_ACTIONS: AuditAction[] = ["training.created", "training.updated", "training.deleted", "attendance.saved", "assignment.created", "assignment.updated", "assignment.deleted", "submission.graded", "announcement.published"];

export const DELETION_ACTIONS: AuditAction[] = ["user.data_erased", "enrollment.removed", "curriculum.module_deleted", "curriculum.lesson_deleted", "training.deleted", "assignment.deleted"];

/** Severity drives the row badge colour. */
export function auditTone(action: string): "destructive" | "warning" | "success" | "outline" {
  if (action === "auth.login_failed" || action === "auth.login_locked" || action === "auth.password_reset_email_failed" || action === "user.invite_email_failed") return "destructive";
  if (DELETION_ACTIONS.includes(action as AuditAction) || action === "user.deactivated" || action === "user.role_changed" || action === "user.password_reset_by_admin") {
    return "warning";
  }
  if (action === "appointment.cancelled") return "warning";
  if (action === "auth.login_success" || action === "user.activated" || action === "appointment.approved" || action === "appointment.completed") return "success";
  return "outline";
}
