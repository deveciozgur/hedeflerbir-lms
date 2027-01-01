import { z } from "zod";

/** What Auth.js `authorize()` verifies. */
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Geçerli bir e-posta adresi girin." })),
  password: z.string().min(8, { error: "Şifre en az 8 karakter olmalı." }).max(128),
});

/** Shown when the "I have read the notice" box is left empty; the same text for the form and for `authorize()`. */
export const KVKK_UNREAD_MESSAGE = "Devam etmek için KVKK Aydınlatma Metni'ni okuduğunu işaretlemelisin.";

/**
 * The login form: credentials plus the "KVKK Aydınlatma Metni'ni okudum" checkbox (login is refused without it).
 * The field keeps its old name; it is an acknowledgement, not consent (see `kvkk.ts`).
 */
export const loginSchema = credentialsSchema.extend({
  kvkkConsent: z.boolean().refine((v) => v, { error: KVKK_UNREAD_MESSAGE }),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const portalSchema = z.enum(["student", "expert"]);
