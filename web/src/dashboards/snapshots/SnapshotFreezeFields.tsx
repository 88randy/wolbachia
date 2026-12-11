import { useQuery } from "@tanstack/react-query";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { TextField } from "../../forms/TextField";
import { useLabScope } from "../../lab/use-lab-scope";
import { useSessionIdentity } from "../../session/use-session-identity";
import { SelectMenu } from "../../ui/SelectMenu";
import { FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../../ui/control-classes";
import { quadrantChoicesOptions } from "../dashboard-query";
import { SNAPSHOT_METRIC_LABELS, SNAPSHOT_METRICS, snapshotCentersOptions } from "./snapshot-query";
import type { SnapshotFreeze } from "./use-snapshot-freeze";

interface Props {
  form: SnapshotFreeze;
  idBase: string;
}

function MetricField({ form, idBase }: Props) {
  const { t } = useTranslation();
  const error = form.errors.metric;
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={`${idBase}-metric`} className={FIELD_LABEL_CLASS}>
        {t("snapshots.form.metric")}
      </label>
      <SelectMenu
        id={`${idBase}-metric`}
        value={form.draft.metric}
        placeholder={t("snapshots.form.metricPlaceholder")}
        options={SNAPSHOT_METRICS.map((value) => ({
          value,
          label: t(SNAPSHOT_METRIC_LABELS[value]),
        }))}
        invalid={error !== undefined}
        onValueChange={(value) => {
          form.set("metric", value);
        }}
      />
      {error && <p className="m-0 text-label text-critical-fg">{t(error)}</p>}
    </div>
  );
}

interface NumberFieldProps {
  id: string;
  label: string;
  maxLength: number;
  value: string;
  error: MessageKey | undefined;
  onChange: (value: string) => void;
}

function NumberField({ id, label, maxLength, value, error, onChange }: NumberFieldProps) {
  const { t } = useTranslation();
  return (
    <TextField
      id={id}
      label={label}
      inputMode="numeric"
      autoComplete="off"
      maxLength={maxLength}
      value={value}
      error={error && t(error)}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
    />
  );
}

function WeekFields({ form, idBase }: Props) {
  const { t } = useTranslation();
  return (
    <FieldGrid>
      <NumberField
        id={`${idBase}-year`}
        label={t("snapshots.form.epiYear")}
        maxLength={4}
        value={form.draft.epiYear}
        error={form.errors.epiYear}
        onChange={(value) => {
          form.set("epiYear", value);
        }}
      />
      <NumberField
        id={`${idBase}-week`}
        label={t("snapshots.form.epiWeek")}
        maxLength={2}
        value={form.draft.epiWeek}
        error={form.errors.epiWeek}
        onChange={(value) => {
          form.set("epiWeek", value);
        }}
      />
    </FieldGrid>
  );
}

interface ChoiceFieldProps {
  id: string;
  label: string;
  value: string;
  options: readonly { value: string; label: string; detail?: string }[];
  onChange: (value: string) => void;
}

function ChoiceField({ id, label, value, options, onChange }: ChoiceFieldProps) {
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>
        {label}
      </label>
      <SelectMenu id={id} value={value} options={options} onValueChange={onChange} />
    </div>
  );
}

function AreaFields({ form, idBase }: Props) {
  const { t } = useTranslation();
  const centers = useQuery(snapshotCentersOptions(useLabScope())).data ?? [];
  const quadrants =
    useQuery(quadrantChoicesOptions(useApiClient(), useSessionIdentity(), form.draft.center))
      .data ?? [];
  return (
    <FieldGrid>
      <ChoiceField
        id={`${idBase}-center`}
        label={t("snapshots.form.center")}
        value={form.draft.center}
        options={[{ value: "", label: t("snapshots.area.organization") }, ...centers]}
        onChange={(value) => {
          form.set("center", value);
        }}
      />
      <ChoiceField
        id={`${idBase}-quadrant`}
        label={t("snapshots.form.quadrant")}
        value={form.draft.quadrant}
        options={[{ value: "", label: t("snapshots.form.allQuadrants") }, ...quadrants]}
        onChange={(value) => {
          form.set("quadrant", value);
        }}
      />
    </FieldGrid>
  );
}

/** What to freeze: the figure, the epidemiological week and the zone (empty = everything). */
export function SnapshotFreezeFields(props: Props) {
  return (
    <div className="flex flex-col gap-5">
      <MetricField {...props} />
      <WeekFields {...props} />
      <AreaFields {...props} />
    </div>
  );
}
