import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { localToday } from "../../dashboards/dashboard-filters";
import { quadrantChoicesOptions } from "../../dashboards/dashboard-query";
import { OptionPicker } from "../../forms/OptionPicker";
import { useOrganizationTimeZone } from "../../format/use-time-zone";
import { useSessionIdentity } from "../../session/use-session-identity";
import { DateField } from "../../ui/DateField";
import { SelectMenu } from "../../ui/SelectMenu";
import { FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../../ui/control-classes";
import { speciesLabelKey } from "./larval-query";
import type { LarvalForm } from "./use-larval-form";

interface Props {
  form: LarvalForm;
  idBase: string;
  species: readonly string[];
}

function SpeciesField({ form, idBase, species }: Props) {
  const { t } = useTranslation();
  const options = species.map((code) => {
    const key = speciesLabelKey(code);
    return { value: code, label: key === undefined ? code : t(key) };
  });
  const error = form.errors.species;
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor={`${idBase}-species`} className={FIELD_LABEL_CLASS}>
        {t("larval.form.species")}
      </label>
      <SelectMenu
        id={`${idBase}-species`}
        value={form.draft.species}
        placeholder={t("larval.form.speciesPlaceholder")}
        options={options}
        invalid={error !== undefined}
        onValueChange={(value) => {
          form.set("species", value);
        }}
      />
      {error && <p className="m-0 text-label text-critical-fg">{t(error)}</p>}
    </div>
  );
}

function QuadrantField({ form, idBase }: Pick<Props, "form" | "idBase">) {
  const { t } = useTranslation();
  const quadrants = useQuery(quadrantChoicesOptions(useApiClient(), useSessionIdentity(), ""));
  const error = form.errors.quadrant;
  return (
    <OptionPicker
      id={`${idBase}-quadrant`}
      label={t("larval.form.quadrant")}
      placeholder={t("larval.form.quadrantPlaceholder")}
      value={form.draft.quadrant}
      options={quadrants.data ?? []}
      isLoading={quadrants.isLoading}
      invalid={error !== undefined}
      error={error && t(error)}
      onChange={(value) => {
        form.set("quadrant", value);
      }}
    />
  );
}

function DateOfSurvey({ form, idBase }: Pick<Props, "form" | "idBase">) {
  const { t } = useTranslation();
  const error = form.errors.surveyedOn;
  return (
    <DateField
      id={`${idBase}-date`}
      label={t("larval.form.date")}
      value={form.draft.surveyedOn}
      max={localToday(useOrganizationTimeZone())}
      error={error && t(error)}
      onChange={(value) => {
        form.set("surveyedOn", value);
      }}
    />
  );
}

/** Where, when and what: the quadrant is picked by code, the date by calendar, the species by name. */
export function LarvalVisitFields(props: Props) {
  return (
    <FieldGrid>
      <QuadrantField form={props.form} idBase={props.idBase} />
      <DateOfSurvey form={props.form} idBase={props.idBase} />
      <SpeciesField {...props} />
    </FieldGrid>
  );
}
