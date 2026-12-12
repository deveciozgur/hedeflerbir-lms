import { describe, expect, it } from "vitest";
import { LIST_PAGE_SIZE, listHref, pageWindow, parseListQuery, searchTerms } from "./list-query";

describe("parseListQuery", () => {
  it("defaults to no search on page 1", () => {
    expect(parseListQuery({})).toEqual({ q: "", page: 1 });
  });

  it("trims and collapses the search and caps its length", () => {
    expect(parseListQuery({ q: "  Ali   Yılmaz " }).q).toBe("Ali Yılmaz");
    expect(parseListQuery({ q: "x".repeat(300) }).q).toHaveLength(100);
  });

  it("takes the first value of repeated params", () => {
    expect(parseListQuery({ q: ["a", "b"], page: ["3", "4"] })).toEqual({ q: "a", page: 3 });
  });

  it("falls back to page 1 for malformed pages", () => {
    for (const page of ["0", "-2", "abc", "", "1e99999"]) expect(parseListQuery({ page }).page).toBe(1);
  });
});

describe("searchTerms", () => {
  it("splits into at most five words", () => {
    expect(searchTerms("ali yıl")).toEqual(["ali", "yıl"]);
    expect(searchTerms("")).toEqual([]);
    expect(searchTerms("a b c d e f g")).toHaveLength(5);
  });
});

describe("pageWindow", () => {
  it("slices the requested page", () => {
    expect(pageWindow(100, 2, 48)).toEqual({ page: 2, pageCount: 3, skip: 48, take: 48 });
  });

  it("clamps a page past the end to the last page", () => {
    expect(pageWindow(100, 9, 48)).toEqual({ page: 3, pageCount: 3, skip: 96, take: 48 });
  });

  it("keeps one empty page for an empty list", () => {
    expect(pageWindow(0, 5)).toEqual({ page: 1, pageCount: 1, skip: 0, take: LIST_PAGE_SIZE });
  });

  it("has 209 pages for 10,000 people", () => {
    expect(pageWindow(10_000, 1).pageCount).toBe(209);
  });
});

describe("listHref", () => {
  it("keeps the search and leaves defaults out", () => {
    expect(listHref("/participants", { q: "", page: 1 })).toBe("/participants");
    expect(listHref("/participants", { q: "ali y", page: 2 })).toBe("/participants?q=ali+y&page=2");
    expect(listHref("/participants", { q: "ali", page: 1 })).toBe("/participants?q=ali");
  });
});
