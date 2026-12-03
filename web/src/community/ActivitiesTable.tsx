import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePeek } from "../components/kit/use-peek";
import { useApiClient } from "../api/ApiClientProvider";
import { DataTable } from "../data-table/DataTable";
import { FilterBar } from "../data-table/FilterBar";
import { pageTableData } from "../data-table/table-data";
import { useTableUrlState } from "../data-table/use-table-url-state";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useCan } from "../session/use-can";
import { useSessionIdentity } from "../session/use-session-identity";
import { Button } from "../ui/Button";
import { Tooltip } from "../ui/Tooltip";
import { useVoidReasonLabel } from "../void";
import { ActivityQuickView } from "./ActivityQuickView";
import { ActivityTotals } from "./ActivityTotals";
import { activityVoidInfo } from "./activity-void";
import {
  activitiesOptions,
  COMMUNITY_PAGE_SIZE,
  COMMUNITY_TABLE,
  COMMUNITY_VOID,
} from "./community-query";
import type { CommunityActivity } from "./community-query";
import { useActivityColumns } from "./use-activity-columns";

const getActivityId = (row: CommunityActivity): string => row.id;

/** "Anular" stays focusable without permission; its tooltip says why. */
function VoidButton({
  row,
  onVoid,
}: {
  row: CommunityActivity;
  onVoid: (row: CommunityActivity) => void;
}) {
  const { t } = useTranslation();
  const canVoid = useCan()(COMMUNITY_VOID);
  const button = (
    <Button
      variant="tertiary"
      size="sm"
      aria-disabled={!canVoid || undefined}
      onClick={() => {
        if (canVoid) onVoid(row);
      }}
    >
      {t("community.void.action")}
    </Button>
  );
  return canVoid ? button : <Tooltip content={t("community.void.noPermission")}>{button}</Tooltip>;
}

function useActivities() {
  const controller = useTableUrlState(COMMUNITY_TABLE);
  const query = useQuery(activitiesOptions(useApiClient(), useSessionIdentity(), controller.state));
  return { controller, query };
}

/** Filter bar (with the totals of every match), the server-paged table and its quick view. */
export function ActivitiesTable({ onVoid }: { onVoid: (row: CommunityActivity) => void }) {
  const { t } = useTranslation();
  const { controller, query } = useActivities();
  const peek = usePeek();
  const formatWhen = useFormatDateTime();
  const reasonLabel = useVoidReasonLabel();
  return (
    <>
      <FilterBar controller={controller} actions={<ActivityTotals totals={query.data?.totals} />} />
      <DataTable
        density="compact"
        caption={t("community.caption")}
        columns={useActivityColumns()}
        getRowId={getActivityId}
        controller={controller}
        data={pageTableData(query, controller.state.page, COMMUNITY_PAGE_SIZE)}
        voidOf={(row) => activityVoidInfo(row, { formatWhen, reasonLabel })}
        rowLink={(row) => peek.linkFor(row.code)}
        rowActions={(row) => (row.is_voided ? null : <VoidButton row={row} onVoid={onVoid} />)}
      />
      <ActivityQuickView rows={query.data?.results} isLoading={query.isLoading} />
    </>
  );
}
