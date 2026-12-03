import { useSearch } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { ViewLinks } from "../../components/kit/ViewLinks";
import type { ViewLink } from "../../components/kit/ViewLinks";
import { MembershipsTable } from "./MembershipsTable";
import { RolesTable } from "./RolesTable";

/**
 * W65 roles and permissions: profiles (the matrix) or memberships, one address each. Every change
 * is saved from its own dialog (scope, copy), so the page has no shared save footer.
 */
export function RolesScreen() {
  const { t } = useTranslation();
  const isMemberships = useSearch({ strict: false })["view"] === "memberships";
  const views: ViewLink[] = [
    {
      id: "roles",
      label: t("orgAdmin.roles.title"),
      link: { to: "/settings/roles" },
      isCurrent: !isMemberships,
    },
    {
      id: "memberships",
      label: t("orgAdmin.members.title"),
      link: { to: "/settings/roles", search: { view: "memberships" } },
      isCurrent: isMemberships,
    },
  ];
  return (
    <ListPage
      title={t("orgAdmin.roles.title")}
      description={t("orgAdmin.roles.hint")}
      views={<ViewLinks label={t("orgAdmin.roles.title")} views={views} />}
    >
      {isMemberships ? <MembershipsTable /> : <RolesTable />}
    </ListPage>
  );
}
