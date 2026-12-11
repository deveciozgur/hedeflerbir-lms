import { describe, expect, it } from "vitest";
import { startThreadAction } from "@/modules/messaging/application/messaging.actions";
import { GET as certificatePdf } from "@/app/api/certificates/[code]/route";
import { GET as exportReport } from "@/app/api/admin/exports/route";
import { RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/server/rate-limit";
import { createUser } from "./support/factories";
import { signInAs } from "./support/session";

describe("rate limits and error bodies (P2-9)", () => {
  it("stops a user who starts too many conversations, without touching another user", async () => {
    const [spammer, other, receiver] = [await createUser(), await createUser(), await createUser()];
    const message = (i: number) => ({ receiverId: receiver.id, subject: `Konu ${i}`, content: "Merhaba" });

    signInAs(spammer);
    for (let i = 0; i < RATE_LIMITS.message.limit; i++) expect((await startThreadAction(message(i))).ok).toBe(true);
    expect(await startThreadAction(message(99))).toEqual({ ok: false, error: RATE_LIMITED_MESSAGE });

    signInAs(other);
    expect((await startThreadAction(message(100))).ok).toBe(true);
  });

  it("limits public certificate requests per client IP and answers with JSON", async () => {
    const get = (ip: string) =>
      certificatePdf(new Request("http://localhost/api/certificates/YOK", { headers: { "x-real-ip": ip } }), { params: Promise.resolve({ code: "YOK" }) });
    for (let i = 0; i < RATE_LIMITS.certificate.limit; i++) expect((await get("203.0.113.9")).status).toBe(404);
    const limited = await get("203.0.113.9");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect(await limited.json()).toEqual({ ok: false, error: RATE_LIMITED_MESSAGE });

    const notFound = await get("203.0.113.10");
    expect(notFound.status).toBe(404);
    expect(await notFound.json()).toMatchObject({ ok: false, error: "Sertifika bulunamadı." });
  });

  it("returns the shared error body without a session", async () => {
    signInAs(null);
    const response = await exportReport(new Request("http://localhost/api/admin/exports?dataset=participants&format=csv"));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({ ok: false, error: expect.any(String) });
  });
});
