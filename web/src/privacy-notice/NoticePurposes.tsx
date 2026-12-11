import { useTranslation } from "react-i18next";
import { Switch } from "../ui/Switch";
import styles from "./notice.module.css";

interface NoticePurposesProps {
  purposes: readonly string[];
  consents: Readonly<Record<string, boolean>>;
  onChange: (purpose: string, isGiven: boolean) => void;
}

/** Optional uses: each one is a separate yes/no that never blocks the confirmation. */
export function NoticePurposes({ purposes, consents, onChange }: NoticePurposesProps) {
  const { t } = useTranslation();
  if (purposes.length === 0) return null;
  return (
    <fieldset className={styles.purposes}>
      <legend className="text-sm font-semibold">{t("privacyNotice.gate.optionalTitle")}</legend>
      <p className="m-0 text-sm text-ink-2">{t("privacyNotice.gate.optionalHint")}</p>
      {purposes.map((purpose) => (
        <Switch
          key={purpose}
          label={purpose}
          isOn={consents[purpose] === true}
          onChange={(isOn) => {
            onChange(purpose, isOn);
          }}
        />
      ))}
    </fieldset>
  );
}
