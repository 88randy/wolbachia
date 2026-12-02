import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { operations, Schemas } from "@wolbachia/api-client";

type SampleQuery = NonNullable<operations["wolbachia_samples_list"]["parameters"]["query"]>;
type SourceFilters = Omit<Schemas["PrevalenceLinks"], "cohort_status"> & {
  cohort_status: NonNullable<SampleQuery["cohort_status"]>;
};

/** Preserve the API's dates, area and exact cohort, including explicit exclusion facets. */
export function W54FigureLink({
  filters,
  children,
  className = "text-action underline underline-offset-2 hover:text-action-strong",
}: {
  /** `null`: nothing to list behind it (an unavailable value), so it stays plain text. */
  filters: SourceFilters | null;
  children: ReactNode;
  className?: string;
}) {
  if (filters === null) return children;
  return (
    <Link to="/dashboards/prevalence/samples" search={{ ...filters }} className={className}>
      {children}
    </Link>
  );
}
