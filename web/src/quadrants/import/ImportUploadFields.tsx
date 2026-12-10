import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useApiClient } from "../../api/ApiClientProvider";
import { centersOptions } from "../../centers/centers-query";
import { FileField } from "../../forms/FileField";
import { TextField } from "../../forms/TextField";
import { useSessionIdentity } from "../../session/use-session-identity";
import { FIELD_LABEL_CLASS } from "../../ui/control-classes";
import { SelectMenu } from "../../ui/SelectMenu";
import styles from "../geography/geography.module.css";

export function useUploadForm() {
  const [center, setCenter] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [codeProperty, setCodeProperty] = useState("code");
  return { center, setCenter, file, setFile, codeProperty, setCodeProperty };
}
export type UploadForm = ReturnType<typeof useUploadForm>;

function CenterField({ form }: { form: UploadForm }) {
  const { t } = useTranslation();
  const id = useId();
  const centers = useQuery(centersOptions(useApiClient(), useSessionIdentity()));
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={FIELD_LABEL_CLASS}>
        {t("mapEditor.field.center")}
      </label>
      <SelectMenu
        id={id}
        value={form.center}
        required
        placeholder={t("mapEditor.field.centerPlaceholder")}
        options={(centers.data ?? []).map((item) => ({
          value: item.id,
          label: item.name,
          detail: item.code,
        }))}
        onValueChange={form.setCenter}
      />
    </div>
  );
}

/** Center, GeoJSON file and the property that names each quadrant. */
export function ImportUploadFields({ form, disabled }: { form: UploadForm; disabled: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <fieldset disabled={disabled} className={styles.fieldset}>
      <CenterField form={form} />
      <FileField
        id={`${id}-file`}
        label={t("mapEditor.import.file")}
        hint={t("mapEditor.import.fileHint")}
        accept=".geojson,.json,application/geo+json,application/json"
        file={form.file}
        disabled={disabled}
        onChange={(event) => {
          form.setFile(event.target.files?.[0]);
        }}
      />
      <TextField
        id={`${id}-code-property`}
        label={t("mapEditor.import.codeProperty")}
        value={form.codeProperty}
        required
        onChange={(event) => {
          form.setCodeProperty(event.target.value);
        }}
      />
    </fieldset>
  );
}
