import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { breadcrumbTrailOf } from "./breadcrumb-path";
import { useBreadcrumbLabelOf } from "./breadcrumb-labels";
import { recalledSearch } from "./list-search-memory";
type Entry = ReturnType<typeof breadcrumbTrailOf>[number];
export function BreadcrumbItem({ entry }: { entry: Entry }) {
  const { t } = useTranslation();
  const registered = useBreadcrumbLabelOf(entry.path);
  const label = entry.key ? t(entry.key) : (registered ?? entry.label);
  return (
    <li>
      {entry.isLinked && !entry.isCurrent ? (
        <Link
          to={entry.to}
          search={recalledSearch(entry.to) as never}
          activeOptions={{ exact: true }}
        >
          {label}
        </Link>
      ) : (
        <span aria-current={entry.isCurrent ? "page" : undefined}>{label}</span>
      )}
    </li>
  );
}
