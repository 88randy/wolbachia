import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { DataTable } from "../../data-table/DataTable";
import { PORTAL_HISTORY_TABLE, portalHistoryOptions } from "../reg-queries";
import type { PortalConfiguration } from "../reg-queries";
import { useRegList } from "../use-reg-list";
import { usePortalHistoryColumns } from "./use-portal-history-columns";

/** Every saved version, newest first, paged by the server. Nothing here can be edited or deleted. */
export function PortalHistory() {
  const { t } = useTranslation();
  const { controller, data } = useRegList<PortalConfiguration>(
    PORTAL_HISTORY_TABLE,
    portalHistoryOptions,
  );
  return (
    <Section
      title={t("regulatory.portal.history.title")}
      description={t("regulatory.portal.history.description")}
      inset="flush"
    >
      <DataTable
        embedded
        density="compact"
        caption={t("regulatory.portal.history.title")}
        columns={usePortalHistoryColumns()}
        getRowId={(row) => String(row.revision)}
        controller={controller}
        data={data}
      />
    </Section>
  );
}
