import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listHref, type ListQuery } from "@/lib/list-query";

/**
 * Search box for a URL-driven list (`?q=`). A GET form: works without JavaScript, and with it `next/form` navigates
 * client-side. A new search starts again on page 1.
 */
export function ListSearch({ pathname, q, label, placeholder }: { pathname: string; q: string; label: string; placeholder: string }) {
  return (
    <Form action={pathname} role="search" aria-label={label} className="flex w-full max-w-md items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input type="search" name="q" defaultValue={q} placeholder={placeholder} aria-label={label} maxLength={100} className="pl-9" />
      </div>
      <Button type="submit" variant="outline">
        Ara
      </Button>
      {q ? (
        <Button asChild variant="ghost" size="icon">
          <Link href={pathname} aria-label="Aramayı temizle">
            <X aria-hidden />
          </Link>
        </Button>
      ) : null}
    </Form>
  );
}

/** Previous / next links for a URL-driven list (`?page=`), keeping the search. Hidden when everything fits one page. */
export function Pager({ pathname, query, pageCount, label = "Sayfalar" }: { pathname: string; query: ListQuery; pageCount: number; label?: string }) {
  if (pageCount <= 1) return null;
  const { page } = query;
  const step = (to: number, children: ReactNode, rel: "prev" | "next") =>
    to < 1 || to > pageCount ? (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    ) : (
      <Button asChild variant="outline" size="sm">
        <Link href={listHref(pathname, { ...query, page: to })} rel={rel}>
          {children}
        </Link>
      </Button>
    );

  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t border-border pt-4">
      {step(
        page - 1,
        <>
          <ChevronLeft aria-hidden /> Önceki
        </>,
        "prev",
      )}
      <p className="text-xs text-muted-foreground">
        Sayfa <span className="font-mono tabular-nums">{page}</span> / <span className="font-mono tabular-nums">{pageCount}</span>
      </p>
      {step(
        page + 1,
        <>
          Sonraki <ChevronRight aria-hidden />
        </>,
        "next",
      )}
    </nav>
  );
}
