"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last-resort boundary: replaces the root layout when it fails itself, so it renders its own <html>/<body>
 * and depends on nothing but the stylesheet (no theme provider, no shared components that might be the cause).
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="tr">
      <body>
        <main className="grid min-h-dvh place-items-center p-6">
          <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
            <h1 className="text-lg font-semibold">Bir şeyler ters gitti</h1>
            <p className="text-sm text-muted-foreground">
              {error.digest
                ? `Beklenmeyen bir hata oluştu. Sorun devam ederse destek ekibine şu kodu iletin: ${error.digest}`
                : "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin."}
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
            >
              Tekrar dene
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
