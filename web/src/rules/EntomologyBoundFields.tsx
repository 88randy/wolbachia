import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";
import { SelectMenu } from "../ui/SelectMenu";
import { BAND_CODES } from "./entomology-bands-query";
import type { BandFormState } from "./use-band-version-form";

// eslint-disable-next-line max-lines-per-function -- Repeated declarative range fields share one change handler.
export function EntomologyBoundFields({ state }: { state: BandFormState }) {
  const { t } = useTranslation();
  const { draft, setDraft, isBusy } = state;
  const change = (index: number, patch: Partial<BandFormState["draft"]["bounds"][number]>) => {
    setDraft({
      ...draft,
      bounds: draft.bounds.map((bound, position) =>
        position === index ? { ...bound, ...patch } : bound,
      ),
    });
  };
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0" disabled={isBusy}>
      <legend className="mb-2 text-sm font-semibold">{t("rules.bands.ranges")}</legend>
      <p className="m-0 text-xs text-ink-2">{t("rules.bands.boundsHint")}</p>
      {draft.bounds.map(
        // eslint-disable-next-line max-lines-per-function -- One declarative range row.
        (bound, index) => (
          <div key={index} className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <label htmlFor={`band-code-${String(index)}`} className="text-xs font-semibold">
                {t("rules.bands.label")}
              </label>
              <SelectMenu
                id={`band-code-${String(index)}`}
                value={bound.code}
                disabled={isBusy}
                options={BAND_CODES.map((code) => ({
                  value: code,
                  label: t(`rules.bandCode.${code}`),
                }))}
                onValueChange={(value) => {
                  const code = BAND_CODES.find((candidate) => candidate === value);
                  if (code) change(index, { code });
                }}
              />
            </div>
            <TextField
              id={`band-lower-${String(index)}`}
              label={t("rules.bands.lower")}
              value={index === 0 ? "0" : (draft.bounds[index - 1]?.upper ?? "")}
              readOnly
            />
            {index === draft.bounds.length - 1 ? (
              <TextField
                id={`band-upper-${String(index)}`}
                label={t("rules.bands.upper")}
                value={t("rules.bands.unbounded")}
                readOnly
              />
            ) : (
              <TextField
                id={`band-upper-${String(index)}`}
                name={`upper-${String(index)}`}
                label={t("rules.bands.upper")}
                type="number"
                inputMode="decimal"
                step="any"
                min={0}
                required
                value={bound.upper}
                onChange={(event) => {
                  change(index, { upper: event.target.value });
                }}
              />
            )}
          </div>
        ),
      )}
      <div className="flex flex-wrap gap-2">
        {draft.bounds.length < BAND_CODES.length && (
          <Button
            variant="secondary"
            onClick={() => {
              setDraft({
                ...draft,
                bounds: [
                  ...draft.bounds,
                  { code: BAND_CODES[draft.bounds.length] ?? "high", upper: "" },
                ],
              });
            }}
          >
            {t("rules.bands.addBand")}
          </Button>
        )}
        {draft.bounds.length > 1 && (
          <Button
            variant="tertiary"
            onClick={() => {
              setDraft({ ...draft, bounds: draft.bounds.slice(0, -1) });
            }}
          >
            {t("rules.bands.removeBand")}
          </Button>
        )}
      </div>
    </fieldset>
  );
}
