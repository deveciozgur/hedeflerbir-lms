import type { Instrumentation } from "next";
import { errorReport } from "@/lib/error-report";

export function register() {}

/** Every unhandled error in a page, server action, route handler or middleware, as one JSON line in the server log. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  console.error(JSON.stringify(errorReport(error, request, context)));
};
