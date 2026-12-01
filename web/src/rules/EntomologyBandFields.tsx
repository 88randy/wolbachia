import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { DateField } from "../ui/DateField";
import { SelectMenu } from "../ui/SelectMenu";
import { BAND_METRICS } from "./entomology-bands-query";
import type { BandFormState } from "./use-band-version-form";

// eslint-disable-next-line max-lines-per-function -- Declarative fields for one immutable publication.
export function EntomologyBandFields({ state }: { state: BandFormState }) {
  const { t } = useTranslation();
  const { draft, setDraft, isBusy } = state;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="band-metric" className="text-xs font-semibold">
          {t("rules.bands.metric")}
        </label>
        <SelectMenu
          id="band-metric"
          value={draft.metric}
          disabled={isBusy}
          options={BAND_METRICS.map((metric) => ({
            value: metric,
            label: t(`rules.bandMetric.${metric}`),
          }))}
          onValueChange={(value) => {
            const metric = BAND_METRICS.find((candidate) => candidate === value);
            if (metric) setDraft({ ...draft, metric });
          }}
        />
      </div>
      <DateField
        id="band-effective-date"
        label={t("rules.bands.effectiveFrom")}
        value={draft.effectiveDate}
        disabled={isBusy}
        error={state.error === "rules.bands.dateRequired" ? t(state.error) : undefined}
        onChange={(effectiveDate) => {
          setDraft({ ...draft, effectiveDate });
          state.setError(undefined);
        }}
      />
      <TextField
        id="band-protocol"
        name="protocol"
        label={t("rules.bands.protocol")}
        required
        maxLength={200}
        autoComplete="off"
        value={draft.protocol}
        disabled={isBusy}
        onChange={(event) => {
          setDraft({ ...draft, protocol: event.target.value });
        }}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="withdrawBands"
          checked={draft.isWithdrawal}
          disabled={isBusy}
          onChange={(event) => {
            setDraft({ ...draft, isWithdrawal: event.target.checked });
          }}
        />
        {t("rules.bands.withdraw")}
      </label>
    </div>
  );
}
