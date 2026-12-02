import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../components/kit/FieldGrid";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { TextField } from "../forms/TextField";
import { Button } from "../ui/Button";

function SampleFields() {
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  return (
    <FieldGrid>
      <TextField
        id="kit-sample-a"
        label={t("kit.gallery.sampleField")}
        hint={t("kit.gallery.sampleHint")}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
      <TextField
        id="kit-sample-b"
        label={t("kit.gallery.sampleField")}
        error={t("kit.gallery.sampleError")}
        defaultValue=""
      />
    </FieldGrid>
  );
}

/** The form template: sections with one label column, aligned fields and the sticky footer. */
export function GalleryForm() {
  const { t } = useTranslation();
  return (
    <FormLayout
      label={t("kit.gallery.forms")}
      onSubmit={(event) => {
        event.preventDefault();
      }}
      footer={
        <FormFooter status={t("kit.gallery.sampleHint")}>
          <Button variant="tertiary">{t("common.actions.cancel")}</Button>
          <Button type="submit">{t("common.actions.save")}</Button>
        </FormFooter>
      }
    >
      <FormSection title={t("kit.gallery.forms")} description={t("kit.gallery.sampleHint")}>
        <SampleFields />
      </FormSection>
    </FormLayout>
  );
}
