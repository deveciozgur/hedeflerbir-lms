/** `after()` callbacks queued by the code under test (see setup.ts). */
export const afterQueue: unknown[] = [];

/** Request headers `next/headers` returns; set `next-action` to make a call look like a server action request. */
export const requestHeaders = new Headers();

/** E-mails the code under test sent: recipient, subject and the e-mail element (render it to read the body). */
export const sentEmails: Array<{ to: string; subject: string; react?: unknown }> = [];

/** Set `remaining` to make that many next sends fail like a provider error. */
export const emailFailures = { remaining: 0 };

/** Runs every queued `after()` callback, including ones they queue themselves, like Next.js after the response. */
export async function flushAfter(): Promise<void> {
  while (afterQueue.length > 0) {
    const task = afterQueue.shift();
    if (typeof task === "function") await task();
    else await task;
  }
}

export class NavigationError extends Error {
  constructor(
    readonly kind: "redirect" | "notFound",
    readonly path: string,
  ) {
    super(`${kind}: ${path}`);
  }
}

/** Calls `fn` and returns the path it redirected to (fails if it didn't redirect). */
export async function redirectOf(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof NavigationError && error.kind === "redirect") return error.path;
    throw error;
  }
  throw new Error("expected a redirect");
}
