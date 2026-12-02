import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { rememberSearch } from "./list-search-memory";

/** Keeps the current list search so the breadcrumb can come back to it from a record. */
export function useRememberSearch(): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    rememberSearch(pathname, search);
  }, [pathname, search]);
}
