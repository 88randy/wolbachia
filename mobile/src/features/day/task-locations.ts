import { VISIBLE_ASSIGNMENTS } from "./pending-work.ts";
import { physicalIdentityStateSql } from "../ovitrap-lifecycle/physical-identity-state.ts";
const WITHOUT_LOCATION = "json_remove(visible.payload,'$.lat','$.lng')";
function currentPhysical(column: string): string {
  return `(SELECT CASE WHEN COUNT(*)=1 THEN MIN(${column}) ELSE NULL END
  FROM lifecycle_courier_projection physical WHERE physical.kind='ovitrap'
    AND json_extract(physical.body,'$.sampling_point_id')=point.id
    AND ${physicalIdentityStateSql({ idSql: "physical.id", pointIdSql: "point.id" })}=0)`;
}
const CURRENT_OVITRAP_CODE = currentPhysical("json_extract(physical.body,'$.code')");
const CURRENT_OVITRAP_ID = currentPhysical("physical.id");
const LOCATION = `'$.lat',json_extract(point.payload,'$.location[1]'),
      '$.lng',json_extract(point.payload,'$.location[0]')`;
/**
 * One read snapshot joins stable UUID + quadrant. Retained/inline task GPS is never current authority,
 * except a release task (#441): its release point and the location pinned at planning travel in the row.
 * A remove task also carries the unique current physical ovitrap at its point, so the day list
 * opens the removal capture directly (#443); without exactly one, the courier scans the QR.
 */
export const LOCATED_ASSIGNMENTS = `WITH visible AS (${VISIBLE_ASSIGNMENTS})
  SELECT CASE WHEN json_extract(visible.payload,'$.action')='release' THEN visible.payload
    WHEN point.id IS NULL THEN ${WITHOUT_LOCATION}
    WHEN json_extract(visible.payload,'$.action')='remove' AND ${CURRENT_OVITRAP_ID} IS NOT NULL
      THEN json_set(${WITHOUT_LOCATION},${LOCATION},'$.ovitrap_id',${CURRENT_OVITRAP_ID})
    ELSE json_set(${WITHOUT_LOCATION},${LOCATION}) END AS payload,visible.kept,visible.server_completed,visible.current_date,
    ${CURRENT_OVITRAP_CODE} AS ovitrap_code
  FROM visible LEFT JOIN day_sampling_point point ON point.id=json_extract(visible.payload,'$.point_id')
    AND point.removed=0 AND json_extract(point.payload,'$.is_retired')=0
    AND json_extract(point.payload,'$.quadrant_id')=json_extract(visible.payload,'$.quadrant_id')`;
