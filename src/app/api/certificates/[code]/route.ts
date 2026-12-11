import { jsonError } from "@/server/http";
import { clientIp } from "@/server/auth/login-throttle";
import { RATE_LIMITED_MESSAGE, rateLimited, retryAfter } from "@/server/rate-limit";
import { appBaseUrl } from "@/server/config";
import { renderCertificatePdf } from "@/server/export/certificate-pdf";
import { findCertificate } from "@/modules/learning/application/certificate.queries";

/** Certificate PDF, rendered on demand. Public by design: the verification code is what the holder shares. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  // Rendering a PDF is the costliest public request; the CDN caches each code, this caps a client walking codes.
  if (rateLimited("certificate", clientIp(request))) return jsonError(429, RATE_LIMITED_MESSAGE, { "Retry-After": retryAfter("certificate") });
  const { code } = await params;
  const certificate = await findCertificate(code);
  if (!certificate) return jsonError(404, "Sertifika bulunamadı.");

  const verifyUrl = new URL(`/verify/${certificate.code}`, appBaseUrl()).toString();
  let pdf: Uint8Array;
  try {
    pdf = await renderCertificatePdf(certificate, verifyUrl);
  } catch (error) {
    console.error(`[certificates] ${certificate.code} render failed`, error);
    return jsonError(500, "Sertifika PDF'i oluşturulamadı. Lütfen daha sonra tekrar deneyin.");
  }

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="HedeflerBir-Sertifika-${certificate.code}.pdf"`,
      // Public and stable for a given code: browsers and CDNs can reuse it instead of re-rendering per request.
      "Cache-Control": "public, max-age=3600",
    },
  });
}
