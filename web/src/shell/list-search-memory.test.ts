import { beforeEach, expect, test } from "vitest";
import { forgetListSearches, recalledSearch, rememberSearch } from "./list-search-memory";

beforeEach(() => {
  window.sessionStorage.clear();
});

test("returns the last search of a path and forgets it once the filters are cleared", () => {
  rememberSearch("/incidents", { status: "open", page: 3 });

  expect(recalledSearch("/incidents")).toEqual({ status: "open", page: 3 });
  expect(recalledSearch("/lab/bags")).toBeUndefined();

  rememberSearch("/incidents", {});

  expect(recalledSearch("/incidents")).toBeUndefined();
});

test("never remembers the open quick view (`peek`)", () => {
  rememberSearch("/incidents", { status: "open", peek: "I-0236" });
  expect(recalledSearch("/incidents")).toEqual({ status: "open" });

  rememberSearch("/lab/bags", { peek: "B-4471" });
  expect(recalledSearch("/lab/bags")).toBeUndefined();
});

test("forgetting removes every list search and nothing else", () => {
  rememberSearch("/incidents", { status: "open" });
  rememberSearch("/lab/bags", { page: 2 });
  window.sessionStorage.setItem("other:key", "kept");

  forgetListSearches();

  expect(recalledSearch("/incidents")).toBeUndefined();
  expect(recalledSearch("/lab/bags")).toBeUndefined();
  expect(window.sessionStorage.getItem("other:key")).toBe("kept");
});
