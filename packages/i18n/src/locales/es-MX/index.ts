import { labAnnotation } from "./labAnnotation.ts";
import { annotationExport } from "./annotationExport.ts";
import { publicCounting } from "./publicCounting.ts";
import { regulatory } from "./regulatory.ts";
import { comparison } from "./comparison.ts";
import { figures } from "./figures.ts";
import { apiKeys } from "./apiKeys.ts";
import { holidays } from "./holidays.ts";
import { portal } from "./portal.ts";
import { notifications } from "./notifications.ts";
import { transfers } from "./transfers.ts";
import { allocation } from "./allocation.ts";
import { permitDocument } from "./permitDocument.ts";
import { permits } from "./permits.ts";
import { centersAdmin } from "./centersAdmin.ts";
import { pcr } from "./pcr.ts";
import { releases } from "./releases.ts";
import { community } from "./community.ts";
import { transferEvidence } from "./transferEvidence.ts";

import { trainings } from "./trainings.ts";
import { evaluations } from "./evaluations.ts";
import { labReception } from "./labReception.ts";
import { larval } from "./larval.ts";
import { labTrace } from "./labTrace.ts";
import { pointPage } from "./pointPage.ts";
import { privacyNotice } from "./privacyNotice.ts";
import { scan } from "./scan.ts";
import { lab } from "./lab.ts";
import { conditions } from "./conditions.ts";
import { incidentTypes } from "./incidentTypes.ts";
import { shift } from "./shift.ts";
import { kit } from "./kit.ts";
import { motoChange } from "./motoChange.ts";
import { scheduling } from "./scheduling.ts";
import { live } from "./live.ts";
import { incidents } from "./incidents.ts";
import { reviews } from "./reviews.ts";
import { relocations } from "./relocations.ts";
import { closure } from "./closure.ts";
import { inventory } from "./inventory.ts";
import { ui } from "./ui.ts";
import { tutorials } from "./tutorials.ts";
import { analytics } from "./analytics.ts";
import { discovery } from "./discovery.ts";
import { refresh } from "./refresh.ts";
import { orgAdmin } from "./orgAdmin.ts";
import { geography } from "./geography.ts";
import { catalogs } from "./catalogs.ts";
/**
 * Mexican Spanish catalog: the SOURCE of the key list. `MessageKey` is derived from it and
 * `../en` must provide the same keys. One file per area; see the package README.
 */
import { fleet } from "./fleet.ts";
import { hub } from "./hub.ts";
import { perm } from "./perm.ts";
import { auth } from "./auth.ts";
import { common } from "./common.ts";
import { errors } from "./errors.ts";
import { mobile } from "./mobile.ts";
import { courier } from "./courier.ts";
import { field } from "./field.ts";
import { shell } from "./shell.ts";
import { phones } from "./phones.ts";
import { platform } from "./platform.ts";
import { mapEditor } from "./mapEditor.ts";
import { mapPicker } from "./mapPicker.ts";
import { labels } from "./labels.ts";
import { users } from "./users.ts";
import { rules } from "./rules.ts";
import { snapshots } from "./snapshots.ts";
import { states } from "./states.ts";
import { sync } from "./sync.ts";
import { table } from "./table.ts";
import { voiding } from "./voiding.ts";
import { status } from "./status.ts";
import { labelFlow } from "./labelFlow.ts";
import { stockScan } from "./stockScan.ts";

import { discrepancies } from "./discrepancies.ts";
export const esMX = {
  ...annotationExport,
  ...publicCounting,
  ...labAnnotation,
  ...conditions,
  ...incidentTypes,
  ...notifications,
  ...transfers,
  ...allocation,
  ...discrepancies,
  ...transferEvidence,
  ...permitDocument,
  ...permits,
  ...centersAdmin,
  ...pcr,
  ...releases,
  ...community,

  ...trainings,
  ...evaluations,
  ...lab,
  ...regulatory,
  ...comparison,
  ...figures,
  ...apiKeys,
  ...holidays,
  ...portal,
  ...shift,
  ...kit,
  ...motoChange,
  ...scheduling,
  ...live,
  ...reviews,
  ...relocations,
  ...closure,
  ...labReception,
  ...larval,
  ...labTrace,
  ...pointPage,
  ...privacyNotice,
  ...scan,
  ...incidents,
  ...inventory,
  ...ui,
  ...tutorials,
  ...analytics,
  ...discovery,
  ...refresh,
  ...orgAdmin,
  ...geography,
  ...catalogs,
  ...fleet,
  ...hub,
  ...perm,
  ...common,
  ...errors,
  ...mobile,
  ...courier,
  ...field,
  ...shell,
  ...snapshots,
  ...states,
  ...auth,
  ...sync,
  ...table,
  ...phones,
  ...platform,
  ...mapEditor,
  ...mapPicker,
  ...labels,
  ...users,
  ...rules,
  ...voiding,
  ...status,
  ...labelFlow,
  ...stockScan,
} as const;

/** Every key of the catalog. */
export type MessageKey = keyof typeof esMX;
