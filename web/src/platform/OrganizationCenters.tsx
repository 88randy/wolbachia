import { useTranslation } from "react-i18next";
import { CardTable } from "../components/kit/CardTable";
import type { CardTableColumn } from "../components/kit/CardTable";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { AddCenterDialog } from "./OrganizationDialogs";
import type { PlatformOrganizationDetail } from "./platform-queries";

type Center = PlatformOrganizationDetail["centers"][number];

function useCenterColumns(): CardTableColumn<Center>[] {
  const { t } = useTranslation();
  return [
    { id: "code", header: t("centersAdmin.col.code"), cell: (row) => row.code, fit: "nowrap" },
    { id: "name", header: t("centersAdmin.col.name"), cell: (row) => row.name },
    {
      id: "status",
      header: t("centersAdmin.col.status"),
      cell: (row) => <StatusBadge domain="center" state={row.is_active ? "active" : "inactive"} />,
    },
  ];
}

/** The organization's work centers: code, name and status, in a table that fits its card. */
export function OrganizationCenters({
  organization,
}: {
  organization: PlatformOrganizationDetail;
}) {
  const { t } = useTranslation();
  const columns = useCenterColumns();
  return (
    <Section
      title={t("platform.detail.centers")}
      inset="flush"
      actions={<AddCenterDialog organization={organization} />}
    >
      {organization.centers.length === 0 ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("platform.detail.noCenters")}</p>
      ) : (
        <CardTable
          label={t("platform.detail.centers")}
          columns={columns}
          rows={organization.centers}
          rowKey={(row) => row.code}
        />
      )}
    </Section>
  );
}
