import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { ViewLinks } from "../../components/kit/ViewLinks";
import { AccessTab } from "./AccessTab";
import { ReceiptsTab } from "./ReceiptsTab";

export type AccessLogTab = "access" | "exports";

/** W60: who viewed or exported personal data. Two views, one address each so each can be shared. */
export function AccessLogPage({ tab }: { tab: AccessLogTab }) {
  const { t } = useTranslation();
  const views = [
    {
      id: "access",
      label: t("regulatory.access.tab.access"),
      link: { to: "/regulatory/access-log" },
      isCurrent: tab === "access",
    },
    {
      id: "exports",
      label: t("regulatory.access.tab.exports"),
      link: { to: "/regulatory/access-log/export-receipts" },
      isCurrent: tab === "exports",
    },
  ] as const;
  return (
    <ListPage
      title={t("regulatory.access.title")}
      description={t("regulatory.access.description")}
      views={<ViewLinks label={t("regulatory.access.tabs")} views={views} />}
    >
      {tab === "access" ? <AccessTab /> : <ReceiptsTab />}
    </ListPage>
  );
}
