import { describe, expect, it } from "vitest";
import { mapPool, retry, TimeoutError, withTimeout } from "./concurrency";

describe("mapPool", () => {
  it("keeps order and never exceeds the limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const out = await mapPool([5, 1, 4, 2, 3], 2, async (n) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, n));
      inFlight--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30]);
    expect(peak).toBe(2);
  });

  it("handles an empty list", async () => {
    expect(await mapPool([], 3, async () => 1)).toEqual([]);
  });
});

describe("retry", () => {
  const noWait = async () => {};

  it("returns after a transient failure", async () => {
    let calls = 0;
    const result = await retry(async () => {
      if (++calls < 2) throw new Error("busy");
      return "sent";
    }, 3, 10, noWait);
    expect(result).toBe("sent");
    expect(calls).toBe(2);
  });

  it("rethrows the last error once attempts run out", async () => {
    let calls = 0;
    await expect(retry(async () => {
      calls++;
      throw new Error(`fail ${calls}`);
    }, 2, 10, noWait)).rejects.toThrow("fail 2");
    expect(calls).toBe(2);
  });
});

describe("withTimeout", () => {
  it("passes a prompt answer through and rejects a late one", async () => {
    await expect(withTimeout(Promise.resolve(7), 50, "Test")).resolves.toBe(7);
    const late = new Promise((resolve) => setTimeout(resolve, 200));
    await expect(withTimeout(late, 20, "Resend")).rejects.toThrow(TimeoutError);
  });
});
