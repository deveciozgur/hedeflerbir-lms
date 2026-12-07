"use client";

import { RouteError } from "@/components/layout/route-error";

/** Catches errors outside the role areas (login portals, password reset, certificate verification). */
export default function RootError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-md">
        <RouteError {...props} />
      </div>
    </main>
  );
}
