import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { StatusBadge } from "../components/kit/StatusBadge";
import type { DataTableColumn } from "../data-table/table-types";
import { useFormatDate, useFormatNumber } from "../format/use-formatters";
import type { PlatformOrganization } from "./platform-queries";

/** The slug is the human code: it opens the organization's record. */
function SlugLink({ slug }: { slug: string }) {
  return (
    <Link
      to="/platform/$slug"
      params={{ slug }}
      className="font-mono font-semibold text-action hover:underline"
    >
      {slug}
    </Link>
  );
}

const IDENTITY: DataTableColumn<PlatformOrganization>[] = [
  { id: "slug", headerKey: "platform.col.slug", cell: (row) => <SlugLink slug={row.slug} /> },
  { id: "name", headerKey: "platform.col.name", cell: (row) => row.name },
  {
    id: "is_active",
    headerKey: "platform.col.status",
    cell: (row) => (
      <StatusBadge domain="organization" state={row.is_active ? "active" : "suspended"} />
    ),
  },
];

/**
 * Organizations list (platform): slug, name, status, people and centers, creation date. The two
 * counts belong to another organization, whose lists the platform view cannot open, so they are
 * plain numbers.
 */
export function useOrganizationColumns(): DataTableColumn<PlatformOrganization>[] {
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  return [
    ...IDENTITY,
    {
      id: "users_count",
      headerKey: "platform.col.users",
      align: "end",
      cell: (row) => formatNumber(row.users_count),
    },
    {
      id: "centers_count",
      headerKey: "platform.col.centers",
      align: "end",
      cell: (row) => formatNumber(row.centers_count),
    },
    {
      id: "created_at",
      headerKey: "platform.col.created",
      cell: (row) => formatDate(row.created_at),
    },
  ];
}

/** The quick view facts of one organization row. */
export function useOrganizationRowFacts(row: PlatformOrganization): Fact[] {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const formatNumber = useFormatNumber();
  return [
    { id: "name", label: t("platform.col.name"), value: row.name },
    { id: "users", label: t("platform.col.users"), value: formatNumber(row.users_count) },
    { id: "centers", label: t("platform.col.centers"), value: formatNumber(row.centers_count) },
    { id: "created", label: t("platform.col.created"), value: formatDate(row.created_at) },
  ];
}
