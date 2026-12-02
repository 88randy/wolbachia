import { useNavigate, useSearch } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { PEEK_PARAM } from "../../data-table/table-state";

type Target = Pick<LinkProps, "to" | "search">;

/**
 * The record open in a list's quick view lives in the URL (`?peek=I-0236`): it can be shared,
 * and the browser Back closes it before leaving the list.
 */
export function usePeek() {
  const search: Readonly<Record<string, string | undefined>> = useSearch({ strict: false });
  const navigate = useNavigate();
  // Typed as a plain target: inferring `to: "."` against every route makes type-checking crawl.
  const target = (next: string | undefined): Target => ({
    to: ".",
    search: { ...search, [PEEK_PARAM]: next },
  });
  return {
    code: search[PEEK_PARAM],
    /** Link target that opens `code` in the quick view, keeping the list's filters. */
    linkFor: (code: string) => target(code),
    close: () => {
      void navigate(target(undefined));
    },
  };
}
