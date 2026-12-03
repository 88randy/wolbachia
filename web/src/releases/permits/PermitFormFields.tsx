import { useTranslation } from "react-i18next";
import { FormSection } from "../../components/kit/FormSection";
import { Stack } from "../../components/kit/Stack";
import { PermitChoiceField } from "./PermitChoiceField";
import { PermitDocumentSection } from "./PermitDocumentSection";
import { PermitTextFields } from "./PermitTextFields";
import { ZoneField } from "./ZoneField";
import type { usePermitForm } from "./use-permit-form";

interface Props {
  form: ReturnType<typeof usePermitForm>;
  /** Appending a version: the code and the quadrant of the permit are not editable. */
  isVersion: boolean;
}

/** Fields of the permit form in three sections (presentational: state from `usePermitForm`). */
export function PermitFormFields({ form, isVersion }: Props) {
  const { t } = useTranslation();
  return (
    <>
      <FormSection title={t("permits.form.sectionIdentity")}>
        <Stack>
          {!isVersion && <PermitTextFields form={form} names={["code"]} />}
          {!isVersion && <PermitChoiceField form={form} field="quadrant" />}
          <PermitChoiceField form={form} field="type" />
          <PermitTextFields form={form} names={["number", "authority"]} />
        </Stack>
      </FormSection>
      <FormSection title={t("permits.document.title")}>
        <Stack>
          <PermitDocumentSection form={form} />
          <PermitTextFields form={form} names={["attestation"]} />
        </Stack>
      </FormSection>
      <FormSection title={t("permits.form.sectionZone")}>
        <Stack>
          <ZoneField form={form} />
          <PermitTextFields form={form} names={["validFrom", "validTo"]} />
        </Stack>
      </FormSection>
    </>
  );
}
