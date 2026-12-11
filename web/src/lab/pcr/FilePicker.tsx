import { useTranslation } from "react-i18next";

const MAX_BYTES = 10 * 1024 * 1024;

interface FilePickerProps {
  id: string;
  label: string;
  accept: readonly string[];
  typeError: string;
  file: File | undefined;
  error: string | undefined;
  onChange: (file: File | undefined, problem: string | undefined) => void;
}

function FileInput(props: Pick<FilePickerProps, "id" | "accept" | "typeError" | "onChange">) {
  const { t } = useTranslation();
  const problemOf = (picked: File | undefined) => {
    if (!picked) return undefined;
    if (!props.accept.includes(picked.type)) return props.typeError;
    return picked.size > MAX_BYTES ? t("pcr.file.tooLarge") : undefined;
  };
  return (
    <input
      id={props.id}
      type="file"
      accept={props.accept.join(",")}
      className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-tint file:px-3 file:py-2 file:text-label file:font-semibold file:text-action-strong"
      onChange={(event) => {
        const picked = event.currentTarget.files?.[0];
        const problem = problemOf(picked);
        props.onChange(problem ? undefined : picked, problem);
      }}
    />
  );
}

export function FilePicker(props: FilePickerProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={props.id} className="text-label font-semibold text-ink">
        {props.label}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <FileInput {...props} />
      </div>
      {props.file && <span className="text-xs text-ink-2">{props.file.name}</span>}
      {props.error && (
        <span role="alert" className="text-xs font-semibold text-critical-fg">
          {props.error}
        </span>
      )}
    </div>
  );
}
