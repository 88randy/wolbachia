import { useTranslation } from "react-i18next";

export function ReasonField(props: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  return (
    <label className="flex flex-col gap-1.5 text-label font-semibold text-ink">
      {t("pcr.reason.label")}
      <textarea
        value={props.value}
        rows={3}
        maxLength={1000}
        required
        className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-normal"
        onChange={(event) => {
          props.onChange(event.currentTarget.value);
        }}
      />
      <span className="text-xs font-normal text-ink-3">{t("pcr.reason.hint")}</span>
    </label>
  );
}
