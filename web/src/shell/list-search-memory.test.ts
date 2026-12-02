import { beforeEach, expect, test } from "vitest";
import { recalledSearch, rememberSearch } from "./list-search-memory";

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
