import { useTranslation } from "react-i18next";
import type { Organization } from "./use-w-03";
import { LogoMark } from "./LogoMark";
import styles from "./organization.module.css";
export function LabelPreview({ settings }: { settings: Organization }) {
  const { t } = useTranslation();
  return (
    <section
      className="flex flex-col gap-2 rounded-xl border border-line p-4"
      aria-label={t("orgAdmin.brand.preview")}
    >
      <h3 className="m-0 text-label font-semibold text-ink">{t("orgAdmin.brand.preview")}</h3>
      <div className={styles.label}>
        <LogoMark name={settings.name} url={settings.logo_url} revision={settings.revision} />
        <strong>{settings.name}</strong>
        <p className={styles.warning}>{t("orgAdmin.brand.inUse")}</p>
        <span>{settings.label_phone}</span>
      </div>
    </section>
  );
}
