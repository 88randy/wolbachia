import { useLayoutEffect, useRef } from "react";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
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

/**
 * Closing the quick view from the panel (Esc, close button) behaves like Back: when the panel was
 * opened from this list, it steps back over every `?peek=` entry it pushed, so Back afterwards
 * leaves the list instead of reopening the panel. A shared link (opened on load) just drops it.
 */
export function useClosePeek(): () => void {
  const peek = usePeek();
  const history = useRouter().history;
  const isOpen = peek.code !== undefined;
  // undefined: closed. null: open since the page loaded (shared link). number: opened here.
  const indexBeforeOpen = useRef<number | null | undefined>(isOpen ? null : undefined);
  useLayoutEffect(() => {
    if (!isOpen) indexBeforeOpen.current = undefined;
    else if (indexBeforeOpen.current === undefined)
      indexBeforeOpen.current = history.location.state.__TSR_index - 1;
  }, [isOpen, history]);
  return () => {
    const before = indexBeforeOpen.current;
    const steps = typeof before === "number" ? history.location.state.__TSR_index - before : 0;
    if (steps > 0) history.go(-steps);
    else peek.close();
  };
}
