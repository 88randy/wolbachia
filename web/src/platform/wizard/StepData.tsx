import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { TextField } from "../../forms/TextField";
import { useStepError } from "./step-props";
import type { StepProps } from "./step-props";
import { slugify } from "./wizard-draft";

function NameField({ draft, errors, onChange }: StepProps) {
  const { t } = useTranslation();
  return (
    <div className="col-span-full">
      <TextField
        id="platform-name"
        label={t("platform.field.name")}
        placeholder={t("platform.field.namePlaceholder")}
        value={draft.name}
        maxLength={200}
        error={useStepError(errors)("name")}
        onChange={(event) => {
          const name = event.target.value;
          onChange(draft.isSlugEdited ? { name } : { name, slug: slugify(name) });
        }}
      />
    </div>
  );
}

/** Step 1: the organization's name and its address (slug, derived from the name until edited). */
export function StepData(props: StepProps) {
  const { t } = useTranslation();
  const { draft, onChange } = props;
  return (
    <FieldGrid>
      <NameField {...props} />
      <TextField
        id="platform-slug"
        label={t("platform.field.slug")}
        hint={t("platform.field.slugHint")}
        value={draft.slug}
        maxLength={64}
        autoCapitalize="none"
        spellCheck={false}
        error={useStepError(props.errors)("slug")}
        onChange={(event) => {
          onChange({ slug: event.target.value.toLowerCase(), isSlugEdited: true });
        }}
      />
    </FieldGrid>
  );
}
