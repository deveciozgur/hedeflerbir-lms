import { appBaseUrl } from "@/server/config";
import { renderCertificatePdf } from "@/server/export/certificate-pdf";
import { findCertificate } from "@/modules/learning/application/certificate.queries";

/** Certificate PDF, rendered on demand. Public by design: the verification code is what the holder shares. */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const certificate = await findCertificate(code);
  if (!certificate) return new Response("Not found", { status: 404 });

  const verifyUrl = new URL(`/verify/${certificate.code}`, appBaseUrl()).toString();
  let pdf: Uint8Array;
  try {
    pdf = await renderCertificatePdf(certificate, verifyUrl);
  } catch (error) {
    console.error(`[certificates] ${certificate.code} render failed`, error);
    return Response.json({ error: "Sertifika PDF'i oluşturulamadı. Lütfen daha sonra tekrar deneyin." }, { status: 500 });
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
