import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineNotice } from "../../ui/InlineNotice";
import { LabListScreen } from "../LabListScreen";
import { LarvalActions } from "./LarvalActions";
import { LarvalVoidButton } from "./LarvalVoidButton";
import { LarvalVoidDialog } from "./LarvalVoidDialog";
import { LARVAL_TABLE, larvalSurveyOptions } from "./larval-query";
import type { LarvalSurvey } from "./larval-query";
import { larvalVoidInfo } from "./larval-void";
import { useLarvalColumns } from "./use-larval-columns";
import { useLarvalDetail } from "./use-larval-detail";
import { useLarvalModuleOff } from "./use-larval-module-off";

const getSurveyId = (row: LarvalSurvey): string => row.id;

function ModuleOffNotice() {
  const { t } = useTranslation();
  return (
    <InlineNotice tone="warning">
      <p className="m-0 font-semibold">{t("larval.moduleOff.title")}</p>
      <p className="m-0">{t("larval.moduleOff.body")}</p>
    </InlineNotice>
  );
}

function LarvalList({ onVoid }: { onVoid: (row: LarvalSurvey) => void }) {
  const { t } = useTranslation();
  const isModuleOff = useLarvalModuleOff();
  return (
    <LabListScreen
      titleKey="larval.list.title"
      descriptionKey="larval.list.description"
      table={LARVAL_TABLE}
      options={larvalSurveyOptions}
      columns={useLarvalColumns()}
      getRowId={getSurveyId}
      detail={useLarvalDetail()}
      actions={<LarvalActions isModuleOff={isModuleOff} />}
      notice={isModuleOff && <ModuleOffNotice />}
      voidOf={(row) => larvalVoidInfo(row, t("larval.void.authorUnknown"))}
      rowActions={(row) =>
        row.is_voided ? null : (
          <LarvalVoidButton row={row} isModuleOff={isModuleOff} onVoid={onVoid} />
        )
      }
    />
  );
}

/**
 * W42, larval studies (optional module): capture, list and void of surveys, with every index the
 * protocol defines. An index with an unverified formula reads "Sin verificar", never a number.
 * With the module off the reads stay and the writes are blocked with their reason.
 */
export function W42Page() {
  const [voiding, setVoiding] = useState<LarvalSurvey>();
  return (
    <>
      <LarvalList onVoid={setVoiding} />
      {voiding !== undefined && (
        <LarvalVoidDialog
          survey={voiding}
          onClose={() => {
            setVoiding(undefined);
          }}
        />
      )}
    </>
  );
}
