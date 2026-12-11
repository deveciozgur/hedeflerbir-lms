/**
 * One structured log line per unhandled server error, keyed on the `digest` Next.js shows users in production
 * ("Hata kodu: ..."), so a user's report can be matched to its stack in the hosting logs. Keeps the path without
 * the query string and never logs headers, cookies or bodies (KVKK). Pure, so it is unit-tested.
 */
export interface RequestErrorInfo {
  path: string;
  method: string;
}

export interface ErrorContextInfo {
  routerKind?: string;
  routePath?: string;
  routeType?: string;
  renderSource?: string;
}

const MAX_MESSAGE = 500;
const MAX_STACK_LINES = 8;

export function errorReport(error: unknown, request: RequestErrorInfo, context: ErrorContextInfo) {
  const err = error instanceof Error ? error : new Error(String(error));
  const digest = (err as Error & { digest?: unknown }).digest;
  return {
    level: "error",
    event: "request_error",
    at: new Date().toISOString(),
    digest: typeof digest === "string" ? digest : undefined,
    name: err.name,
    message: err.message.slice(0, MAX_MESSAGE),
    stack: err.stack?.split("\n").slice(1, MAX_STACK_LINES + 1).map((line) => line.trim()),
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource,
  };
}
