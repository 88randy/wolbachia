import { useTranslation } from "react-i18next";
import styles from "../../permits/permits.module.css";

/** Every code that will be created, before sending. */
export function BulkPreview({ codes }: { codes: readonly string[] }) {
  const { t } = useTranslation();
  if (codes.length === 0) return <p className={styles.muted}>{t("releases.bulk.previewEmpty")}</p>;
  const title = t("releases.bulk.preview", { count: codes.length });
  return (
    <section aria-label={title}>
      <h3 className={styles.muted}>{title}</h3>
      <ul className={styles.code}>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </section>
  );
}
