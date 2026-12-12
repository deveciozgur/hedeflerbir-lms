/**
 * URL-driven list search and pagination (`?q=` and `?page=`), shared by the people lists. Pure: the page reads its
 * `searchParams`, the query turns the result into `skip`/`take`, the pager builds its links.
 */

/** Cards per page: divisible by the grid's 1/2/3/4 columns. */
export const LIST_PAGE_SIZE = 48;
const MAX_QUERY_LENGTH = 100;
const MAX_TERMS = 5;

export interface ListQuery {
  /** Trimmed search text, "" when absent. */
  q: string;
  /** Requested page, 1-based (clamped to the last page by `pageWindow`). */
  page: number;
}

type RawParam = string | string[] | undefined;

const first = (value: RawParam) => (Array.isArray(value) ? value[0] : value) ?? "";

/** Reads `?q=` and `?page=`; anything malformed falls back to no search and page 1. */
export function parseListQuery(params: { q?: RawParam; page?: RawParam }): ListQuery {
  const q = first(params.q).replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
  const page = Number.parseInt(first(params.page), 10);
  return { q, page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
}

/** The words of a search; every word has to match one of the searched fields ("ali yıl" finds Ali Yılmaz). */
export const searchTerms = (q: string): string[] => q.split(" ").filter(Boolean).slice(0, MAX_TERMS);

export interface PageWindow {
  page: number;
  pageCount: number;
  skip: number;
  take: number;
}

/** The slice for `page`; a page past the end shows the last page, an empty list has one (empty) page. */
export function pageWindow(total: number, page: number, size = LIST_PAGE_SIZE): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page)), pageCount);
  return { page: current, pageCount, skip: (current - 1) * size, take: size };
}

/** Link to another page of the same list, keeping the search; page 1 and an empty search stay out of the URL. */
export function listHref(pathname: string, { q, page }: ListQuery): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
}
