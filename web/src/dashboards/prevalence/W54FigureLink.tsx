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
}: {
  filters: SourceFilters;
  children: ReactNode;
}) {
  return (
    <Link
      to="/samples"
      search={{ ...filters }}
      className="text-action underline underline-offset-2 hover:text-action-strong"
    >
      {children}
    </Link>
  );
}
