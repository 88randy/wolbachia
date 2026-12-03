import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { InlineNotice } from "../../ui/InlineNotice";
import { BlockerActions, BlockerLabel, BlockerReference } from "./ClosureBlockerCells";
import type { Blocker } from "./ClosureBlockerCells";
import { readinessKey } from "./closure-policy";
import type { Readiness } from "./closure-policy";

interface Props {
  readiness: Readiness;
  quadrantCode: string;
  refresh: () => void;
}

function useBlockerColumns({ quadrantCode, refresh }: Props): CardTableColumn<Blocker>[] {
  const { t } = useTranslation();
  return [
    {
      id: "blocker",
      header: t("closure.blocker.title"),
      cell: (blocker) => <BlockerLabel blocker={blocker} />,
    },
    {
      id: "reference",
      header: t("closure.blocker.referenceHeader"),
      fit: "nowrap",
      cell: (blocker) => <BlockerReference blocker={blocker} />,
    },
    {
      id: "actions",
      header: t("closure.blocker.actionsHeader"),
      fit: "nowrap",
      cell: (blocker) => (
        <BlockerActions blocker={blocker} quadrantCode={quadrantCode} refresh={refresh} />
      ),
    },
  ];
}

/** One compact row per blocker; who resolves them is said once (section text and close button). */
export function ClosureBlockers(props: Props) {
  const { t } = useTranslation();
  const columns = useBlockerColumns(props);
  const { readiness } = props;
  if (!readiness.blockers.length)
    return (
      <InlineNotice tone={readiness.is_closed ? "success" : "info"}>
        {t(readinessKey(readiness))}
      </InlineNotice>
    );
  return (
    // No landmark of its own: the table's scroll region already carries the name.
    <div className="overflow-hidden rounded-md border border-line text-label">
      {readiness.is_closed && <p className="m-0 px-3 py-2">{t("closure.readiness.closed")}</p>}
      <CardTable
        label={t("closure.blocker.title")}
        columns={columns}
        rows={readiness.blockers}
        rowKey={(blocker) =>
          `${blocker.reason}|${blocker.id ?? String(readiness.blockers.indexOf(blocker))}`
        }
      />
    </div>
  );
}
