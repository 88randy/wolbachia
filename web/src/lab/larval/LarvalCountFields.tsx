import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { TextField } from "../../forms/TextField";
import { COUNT_FIELDS } from "./larval-draft";
import type { DraftField } from "./larval-draft";
import type { LarvalForm } from "./use-larval-form";

const LABELS = {
  housesInspected: "larval.form.housesInspected",
  housesPositive: "larval.form.housesPositive",
  containersInspected: "larval.form.containersInspected",
  containersPositive: "larval.form.containersPositive",
  totalPupae: "larval.form.totalPupae",
  housesPositivePupae: "larval.form.housesPositivePupae",
} as const satisfies Partial<Record<DraftField, MessageKey>>;

/** The six counts of one visit: whole numbers, each with its own error under it. */
export function LarvalCountFields({ form, idBase }: { form: LarvalForm; idBase: string }) {
  const { t } = useTranslation();
  return (
    <FieldGrid>
      {COUNT_FIELDS.map((field) => {
        const error = form.errors[field];
        return (
          <TextField
            key={field}
            id={`${idBase}-${field}`}
            label={t(LABELS[field])}
            inputMode="numeric"
            autoComplete="off"
            value={form.draft[field]}
            error={error && t(error)}
            onChange={(event) => {
              form.set(field, event.currentTarget.value);
            }}
          />
        );
      })}
    </FieldGrid>
  );
}
