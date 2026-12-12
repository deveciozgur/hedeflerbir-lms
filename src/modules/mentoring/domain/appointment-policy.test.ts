import { describe, expect, it } from "vitest";
import { APPOINTMENT_STATUS_LABELS, CANCELLATION_CUTOFF_HOURS, canApprove, canBook, canCancel, canComplete, type AppointmentStatus } from "./appointment-policy";

const now = new Date("2026-12-12T12:00:00Z");
const inHours = (hours: number) => new Date(now.getTime() + hours * 3_600_000);

describe("canBook", () => {
  it("allows an open future slot", () => {
    expect(canBook({ startTime: inHours(1), isBooked: false }, now)).toEqual({ allowed: true });
  });

  it("refuses a booked slot first", () => {
    expect(canBook({ startTime: inHours(-1), isBooked: true }, now)).toEqual({ allowed: false, reason: "Bu saat az önce başka bir katılımcı tarafından alındı." });
  });

  it("refuses a slot that has started", () => {
    expect(canBook({ startTime: now, isBooked: false }, now)).toEqual({ allowed: false, reason: "Geçmiş bir saate randevu alınamaz." });
    expect(canBook({ startTime: inHours(-1), isBooked: false }, now)).toMatchObject({ allowed: false });
  });
});

describe("canCancel", () => {
  it("allows a PENDING session at any time", () => {
    for (const start of [inHours(-5), now, inHours(1), inHours(48)]) {
      expect(canCancel({ status: "PENDING", startTime: start }, now)).toEqual({ allowed: true });
    }
  });

  it("allows a CONFIRMED session up to the cutoff", () => {
    expect(CANCELLATION_CUTOFF_HOURS).toBe(2);
    expect(canCancel({ status: "CONFIRMED", startTime: inHours(2) }, now)).toEqual({ allowed: true });
    expect(canCancel({ status: "CONFIRMED", startTime: inHours(24) }, now)).toEqual({ allowed: true });
  });

  it("refuses a CONFIRMED session inside the cutoff or past", () => {
    const reason = "Seansa 2 saatten az kaldığı için iptal edilemez.";
    expect(canCancel({ status: "CONFIRMED", startTime: inHours(1.99) }, now)).toEqual({ allowed: false, reason });
    expect(canCancel({ status: "CONFIRMED", startTime: inHours(-1) }, now)).toEqual({ allowed: false, reason });
  });

  it.each(["CANCELLED", "COMPLETED"] as const)("refuses a %s session", (status) => {
    expect(canCancel({ status, startTime: inHours(24) }, now)).toEqual({ allowed: false, reason: "Yalnızca onaylı randevular iptal edilebilir." });
  });
});

describe("canComplete", () => {
  it("allows a CONFIRMED session once it has started", () => {
    expect(canComplete({ status: "CONFIRMED", startTime: now }, now)).toEqual({ allowed: true });
    expect(canComplete({ status: "CONFIRMED", startTime: inHours(-3) }, now)).toEqual({ allowed: true });
  });

  it("refuses before the start", () => {
    expect(canComplete({ status: "CONFIRMED", startTime: inHours(0.1) }, now)).toEqual({ allowed: false, reason: "Seans başlamadan tamamlandı olarak işaretlenemez." });
  });

  it.each(["PENDING", "CANCELLED", "COMPLETED"] as const)("refuses a %s session", (status) => {
    expect(canComplete({ status, startTime: inHours(-1) }, now)).toEqual({ allowed: false, reason: "Randevu onaylı durumda değil." });
  });
});

describe("canApprove", () => {
  it("allows a future PENDING session", () => {
    expect(canApprove({ status: "PENDING", startTime: inHours(1) }, now)).toEqual({ allowed: true });
  });

  it("refuses one whose start has come", () => {
    const reason = "Başlangıç saati geçmiş bir seans onaylanamaz.";
    expect(canApprove({ status: "PENDING", startTime: now }, now)).toEqual({ allowed: false, reason });
    expect(canApprove({ status: "PENDING", startTime: inHours(-1) }, now)).toEqual({ allowed: false, reason });
  });

  it.each(["CONFIRMED", "CANCELLED", "COMPLETED"] as const)("refuses a %s session", (status) => {
    expect(canApprove({ status, startTime: inHours(24) }, now)).toEqual({ allowed: false, reason: "Bu seans onay beklemiyor." });
  });
});

describe("APPOINTMENT_STATUS_LABELS", () => {
  it("labels every status", () => {
    const statuses: AppointmentStatus[] = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];
    for (const status of statuses) expect(APPOINTMENT_STATUS_LABELS[status]).toBeTruthy();
  });
});
