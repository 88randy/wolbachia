import { useTranslation } from "react-i18next";
import { CardTable } from "../components/kit/CardTable";
import type { CardTableColumn } from "../components/kit/CardTable";
import { Section } from "../components/kit/Section";
import { StatusBadge } from "../components/kit/StatusBadge";
import { AddAdminDialog } from "./OrganizationDialogs";
import type { PlatformOrganizationDetail } from "./platform-queries";

type Admin = PlatformOrganizationDetail["admins"][number];

const adminName = (admin: Admin) =>
  [admin.first_name, admin.last_name].filter(Boolean).join(" ") || admin.username;

function useAdminColumns(): CardTableColumn<Admin>[] {
  const { t } = useTranslation();
  return [
    { id: "name", header: t("platform.col.admin"), cell: adminName },
    {
      id: "account",
      header: t("platform.col.account"),
      cell: (row) => `${row.username} · ${row.email}`,
      priority: "low",
    },
    {
      id: "status",
      header: t("platform.col.status"),
      cell: (row) => <StatusBadge domain="user" state={row.is_active ? "active" : "inactive"} />,
    },
  ];
}

/** The organization's administrators: name, account (user · email) and status. */
export function OrganizationAdmins({ organization }: { organization: PlatformOrganizationDetail }) {
  const { t } = useTranslation();
  const columns = useAdminColumns();
  return (
    <Section
      title={t("platform.detail.admins")}
      inset="flush"
      actions={<AddAdminDialog organization={organization} />}
    >
      {organization.admins.length === 0 ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("platform.detail.noAdmins")}</p>
      ) : (
        <CardTable
          label={t("platform.detail.admins")}
          columns={columns}
          rows={organization.admins}
          rowKey={(row) => row.username}
        />
      )}
    </Section>
  );
}
