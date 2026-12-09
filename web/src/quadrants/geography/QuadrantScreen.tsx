import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { RecordPage } from "../../components/kit/RecordPage";
import { Section } from "../../components/kit/Section";
import { DetailCenter } from "../../components/templates/DetailCenter";
import { buttonVariants } from "../../ui/button-variants";
import { MapEditorWorkspace } from "../editor/MapEditorWorkspace";
import { RecordLabels } from "./RecordLabels";
import type { GeographyScope } from "./use-w-15";
import { ReadOnlyQuadrantMap } from "./ReadOnlyQuadrantMap";
import { W24Page } from "./W24Page";
import { MeasureFacts } from "./MeasureFacts";
import { ClosedQuadrantNotice } from "./ClosedQuadrantNotice";
interface Props {
  scope: GeographyScope;
  quadrant: Schemas["Quadrant"];
  refresh: () => Promise<number | null>;
}

/** The closure wizard (W33), for who may close quadrants. */
function CloseAction({ scope, code }: { scope: GeographyScope; code: string }) {
  const { t } = useTranslation();
  if (!scope.me.permissions.includes("quadrant.close")) return null;
  return (
    <Link
      to="/quadrants/$code/closure"
      params={{ code }}
      className={buttonVariants({ variant: "secondary" })}
    >
      {t("closure.actions.close")}
    </Link>
  );
}

/**
 * W23/W24 on the record template, full width: the map editor is the work surface (owner
 * exception, its own layout) and coordinates are never typed; versions, blocks and points below.
 */
export function QuadrantScreen({ scope, quadrant, refresh }: Props) {
  const { t } = useTranslation();
  const canEdit = scope.canPublish || scope.canCreatePoint;
  return (
    <RecordPage
      code={quadrant.code}
      kind={t("discovery.typeOne.quadrant")}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-x-6 gap-y-1">
          <DetailCenter centerId={quadrant.center} />
          <MeasureFacts version={quadrant.current_version} />
        </span>
      }
      actions={<CloseAction scope={scope} code={quadrant.code} />}
    >
      <ClosedQuadrantNotice scope={scope} quadrant={quadrant} refresh={refresh} />
      {canEdit ? (
        <MapEditorWorkspace scope={scope} focusCode={quadrant.code} />
      ) : (
        <Section title={t("geography.map.label")} inset="flush">
          <ReadOnlyQuadrantMap scope={scope} quadrant={quadrant} />
        </Section>
      )}
      <RecordLabels>
        <W24Page scope={scope} quadrant={quadrant} />
      </RecordLabels>
    </RecordPage>
  );
}
