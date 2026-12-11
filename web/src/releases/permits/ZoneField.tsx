import type { MessageKey } from "@wolbachia/i18n";
import { lazy, Suspense, useId, useState } from "react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../ui/Button";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { InlineNotice } from "../../ui/InlineNotice";
import { parsePolygon } from "./permit-geometry";
import type { PolygonBody } from "./permit-geometry";
import { PermitZoneTable } from "./PermitZoneTable";
import type { usePermitForm } from "./use-permit-form";
import { useZoneMapSource } from "./use-zone-map-source";
import { ZoneQuadrantPicker } from "./ZoneQuadrantPicker";

const ZoneDrawMap = lazy(() => import("./ZoneDrawMap"));

type Mode = "draw" | "quadrants";

interface Props {
  form: ReturnType<typeof usePermitForm>;
}

function ModeButton(props: { label: string; active: boolean; onPick: () => void }) {
  return (
    <Button
      variant={props.active ? "secondary" : "tertiary"}
      size="sm"
      aria-pressed={props.active}
      onClick={props.onPick}
    >
      {props.label}
    </Button>
  );
}

interface DrawProps {
  form: ReturnType<typeof usePermitForm>;
  source: NonNullable<ReturnType<typeof useZoneMapSource>["source"]>;
  quadrants: ComponentProps<typeof ZoneDrawMap>["quadrants"];
  write: (next: PolygonBody | null) => void;
  onFailure: () => void;
}

function ZoneDraw({ form, source, quadrants, write, onFailure }: DrawProps) {
  return (
    <Suspense fallback={<CardSkeleton />}>
      <ZoneDrawMap
        source={source}
        quadrants={quadrants}
        zone={parsePolygon(form.draft.geometry)}
        onZone={write}
        onFailure={onFailure}
      />
    </Suspense>
  );
}

function ZoneModes(props: {
  mode: Mode;
  canDraw: boolean;
  isFailed: boolean;
  onMode: (mode: Mode) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2">
      {props.canDraw && !props.isFailed && (
        <ModeButton
          label={t("permits.zone.modeDraw")}
          active={props.mode === "draw"}
          onPick={() => {
            props.onMode("draw");
          }}
        />
      )}
      <ModeButton
        label={t("permits.zone.modeQuadrants")}
        active={props.mode === "quadrants"}
        onPick={() => {
          props.onMode("quadrants");
        }}
      />
    </div>
  );
}

function ZoneFooter(props: { id: string; error: MessageKey | undefined; geometry: string }) {
  const { t } = useTranslation();
  return (
    <>
      <p
        id={props.id}
        role={props.error === undefined ? undefined : "alert"}
        className="m-0 text-xs text-critical-fg"
      >
        {props.error === undefined ? "" : t(props.error)}
      </p>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-ink-2">
          {t("permits.zone.advanced")}
        </summary>
        <PermitZoneTable geometry={parsePolygon(props.geometry)} />
      </details>
    </>
  );
}

interface BodyProps {
  form: ReturnType<typeof usePermitForm>;
  mode: Mode;
  canDraw: boolean;
  isFailed: boolean;
  onMode: (mode: Mode) => void;
  onFailed: () => void;
}

function ZoneBody(props: BodyProps) {
  const { form, mode, canDraw, isFailed, onMode, onFailed } = props;
  const { source } = useZoneMapSource();
  const [picked, setPicked] = useState<string[]>([]);
  const quadrants = form.choices?.quadrants ?? [];
  const write = (next: PolygonBody | null) => {
    form.change("geometry", next === null ? "" : JSON.stringify(next));
  };
  if (mode === "draw" && source !== null && canDraw && !isFailed) {
    return (
      <ZoneDraw
        {...{ form, source, quadrants, write }}
        onFailure={() => {
          onFailed();
          onMode("quadrants");
        }}
      />
    );
  }
  return (
    <ZoneQuadrantPicker
      quadrants={quadrants}
      selected={picked}
      onSelect={(ids, next) => {
        setPicked(ids);
        write(next);
      }}
    />
  );
}

/**
 * The permit zone is never typed: it is drawn on the map, or built from ticked quadrants. The
 * vertices are shown read-only under "Avanzado".
 */
export function ZoneField({ form }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const { canDraw } = useZoneMapSource();
  const [mode, setMode] = useState<Mode>(canDraw ? "draw" : "quadrants");
  const [failed, setFailed] = useState(false);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" aria-describedby={`${id}-e`}>
      <legend className="mb-1 text-label font-semibold text-ink">
        {t("permits.form.geometry")}
      </legend>
      <ZoneModes {...{ mode, canDraw, isFailed: failed }} onMode={setMode} />
      <ZoneBody
        {...{ form, mode, canDraw }}
        isFailed={failed}
        onMode={setMode}
        onFailed={() => {
          setFailed(true);
        }}
      />
      {failed && <InlineNotice tone="info">{t("permits.zone.mapUnavailable")}</InlineNotice>}
      <ZoneFooter id={`${id}-e`} error={form.errors.geometry} geometry={form.draft.geometry} />
    </fieldset>
  );
}
