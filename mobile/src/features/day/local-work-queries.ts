import { CURRENT_CAPTURE_CONTEXT } from "../ovitrap-lifecycle/context-sql.ts";

const OWNED_LIFECYCLE = `EXISTS(SELECT 1 FROM lifecycle_courier_projection origin
  JOIN (${CURRENT_CAPTURE_CONTEXT}) context ON json_extract(origin.body,'$.ownerKey')=json_extract(context.value,'$.ownerKey')
  WHERE origin.id=json_extract(draft,'$.eventId') AND origin.kind IN ('lifecycle.owned-draft','lifecycle.owned-source'))`;
const OWNED_RELEASE = `owner_key=(SELECT json_extract(value,'$.ownerKey') FROM (${CURRENT_CAPTURE_CONTEXT}))`;

/** Exact stored producers only; no mutation, inferred task authority or alternate transport. */
const LOCAL_WORK_EVENTS = `WITH captures AS (
  SELECT event_id,draft FROM ovitrap_capture
  UNION ALL SELECT event_id,draft FROM lifecycle_capture WHERE ${OWNED_LIFECYCLE}
  UNION ALL SELECT event_id,draft FROM release_draft WHERE event_id IS NOT NULL AND ${OWNED_RELEASE}
) SELECT e.id,e.payload,e.device_time,e.type,e.local_status,c.draft AS capture_draft,
    NULL AS draft,e.seq AS sort_order,
    (SELECT json_extract(body,'$.code') FROM lifecycle_courier_projection
      WHERE kind='ovitrap' AND id=json_extract(e.payload,'$.ovitrap_id')) AS ovitrap_code
  FROM outbox_event e LEFT JOIN captures c ON c.event_id=e.id
  WHERE e.type IN ('ovitrap.place','ovitrap.check','ovitrap.replace','ovitrap.relocate','ovitrap.remove','release.record')
    AND NOT EXISTS(SELECT 1 FROM outbox_event v WHERE v.type='record.void'
      AND v.voids_event_id=e.id AND v.local_status!='rejected')`;

const LOCAL_WORK_DRAFTS = `SELECT draft FROM ovitrap_draft WHERE event_id IS NULL
  UNION ALL SELECT draft FROM lifecycle_draft WHERE event_id IS NULL AND ${OWNED_LIFECYCLE}
  UNION ALL SELECT draft FROM release_draft WHERE event_id IS NULL AND superseded_by IS NULL AND ${OWNED_RELEASE}`;

/** One SQLite statement prevents joining a pre-save event list to post-save draft state. */
export const LOCAL_WORK_QUERY = `${LOCAL_WORK_EVENTS} UNION ALL
  SELECT NULL,NULL,NULL,NULL,NULL,NULL,draft,NULL,NULL FROM (${LOCAL_WORK_DRAFTS}) ORDER BY sort_order`;
