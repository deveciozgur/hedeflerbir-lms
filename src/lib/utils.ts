import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** The app-wide keyboard focus ring (on page/card surfaces; inside popovers and sheets offset against `ring-offset-popover`). */
export const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
/** Focus ring for elements inside popovers, sheets and dialogs (the offset matches the overlay surface). */
export const focusRingPopover = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover";
/** Focus ring drawn inside the element: full-bleed rows in lists and tables where an outer ring would be clipped. */
export const focusRingInset = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** Small muted header link on cards ("Tümü →", "Seanslar →"). */
export const subtleLinkClass = `inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground ${focusRing}`;

export const initials = (name: string, surname: string) =>
  `${name.charAt(0)}${surname.charAt(0)}`.toLocaleUpperCase("tr-TR");

export const fullName = (person: { name: string; surname: string }) => `${person.name} ${person.surname}`;

/** "Unity · C# · Oyun Mimarisi" → ["Unity", "C#", "Oyun Mimarisi"] (also splits on commas and slashes). */
export const splitTags = (value: string | null | undefined) =>
  (value ?? "").split(/[·,/|]/).map((t) => t.trim()).filter(Boolean);

export const clamp =(value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));
