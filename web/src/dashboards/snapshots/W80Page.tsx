import { LabListScreen } from "../../lab/LabListScreen";
import { useCan } from "../../session/use-can";
import { SnapshotFreezeSheet } from "./SnapshotFreezeSheet";
import { SNAPSHOT_FREEZE } from "../permissions";
import { SNAPSHOT_TABLE, snapshotOptions } from "./snapshot-query";
import type { MetricSnapshot } from "./snapshot-query";
import { SNAPSHOT_COLUMNS } from "./snapshot-columns";
import { useSnapshotDetail } from "./use-snapshot-detail";

const getSnapshotId = (row: MetricSnapshot): string => row.id;

/**
 * W80, frozen weekly figures: the list of stored snapshots with their revisions (a new freeze
 * never replaces an earlier one) and the freeze action for those who hold the permission.
 */
export function W80Page() {
  const canFreeze = useCan()(SNAPSHOT_FREEZE);
  return (
    <LabListScreen
      titleKey="snapshots.list.title"
      descriptionKey="snapshots.list.description"
      table={SNAPSHOT_TABLE}
      options={snapshotOptions}
      columns={SNAPSHOT_COLUMNS}
      getRowId={getSnapshotId}
      detail={useSnapshotDetail()}
      actions={canFreeze && <SnapshotFreezeSheet />}
    />
  );
}
