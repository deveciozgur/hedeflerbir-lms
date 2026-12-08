import { z } from "zod";

/** Record ids are cuids (letters, digits; `-`/`_` allowed for safety), never longer than 64 characters. */
const idSchema = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

/**
 * A record id taken from client input (a server action argument). Anything that isn't a plain id string becomes ""
 * so the Prisma lookup simply finds nothing and the action gives its usual "not found" answer.
 */
export const recordId = (value: unknown): string => {
  const parsed = idSchema.safeParse(value);
  return parsed.success ? parsed.data : "";
};
