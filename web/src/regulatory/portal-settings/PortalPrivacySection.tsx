import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { TextField } from "../../forms/TextField";
import { InlineNotice } from "../../ui/InlineNotice";
import { Switch } from "../../ui/Switch";
import { MODE_LABEL } from "./portal-config";
import type { SuppressionMode } from "./portal-config";
import { useProblemText } from "./use-problem-text";
import type { PortalForm } from "./use-portal-form";

const MODES: readonly SuppressionMode[] = ["threshold", "none"];

function ModeChoice({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2 p-0 text-label font-semibold text-ink">
        {t("regulatory.portal.mode")}
      </legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {MODES.map((mode) => (
          <label key={mode} className="flex items-center gap-2.5 text-label text-ink">
            <input
              type="radio"
              name="portal-mode"
              checked={form.draft.mode === mode}
              onChange={() => {
                form.patch({ mode });
              }}
            />
            {t(MODE_LABEL[mode])}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ThresholdField({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  const say = useProblemText();
  return (
    <TextField
      id="portal-min-cell"
      label={t("regulatory.portal.minCell")}
      hint={t("regulatory.portal.minCellHint")}
      error={say(form.problems.min_cell)}
      type="number"
      inputMode="numeric"
      min={2}
      value={form.draft.minCell}
      onChange={(event) => {
        form.patch({ minCell: event.target.value });
      }}
    />
  );
}

function ShowEverything({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  const say = useProblemText();
  const error = say(form.problems.show_everything_ack);
  return (
    <div className="flex flex-col gap-3">
      <InlineNotice tone="warning">{t("regulatory.portal.showEverythingWarning")}</InlineNotice>
      <label className="flex items-start gap-2.5 text-label font-semibold text-ink">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={form.draft.ack}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : "portal-ack-error"}
          onChange={(event) => {
            form.patch({ ack: event.target.checked });
          }}
        />
        {t("regulatory.portal.showEverythingAck")}
      </label>
      {error !== undefined && (
        <p id="portal-ack-error" className="m-0 text-xs font-semibold text-critical-fg">
          {error}
        </p>
      )}
    </div>
  );
}

/** Small-cell protection: a threshold k, or an acknowledged "show everything". */
export function PortalPrivacySection({ form }: { form: PortalForm }) {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t("regulatory.portal.privacyTitle")}
      description={t("regulatory.portal.privacyDescription")}
    >
      <div className="flex max-w-xl flex-col gap-4">
        <ModeChoice form={form} />
        {form.draft.mode === "threshold" ? (
          <ThresholdField form={form} />
        ) : (
          <ShowEverything form={form} />
        )}
        <div className="flex flex-col gap-1">
          <Switch
            label={t("regulatory.portal.excludeOpenBlind")}
            isOn={form.draft.excludeOpenBlind}
            onChange={(excludeOpenBlind) => {
              form.patch({ excludeOpenBlind });
            }}
          />
          <p className="m-0 text-label text-ink-2">{t("regulatory.portal.excludeOpenBlindHint")}</p>
        </div>
      </div>
    </FormSection>
  );
}
