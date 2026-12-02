import { useTranslation } from "react-i18next";
import { Card } from "../ui/Card";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import styles from "./fleet.module.css";
import page from "../styles/page.module.css";
export function FleetRecordState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <section className={page.page}>
      {error !== null ? (
        <Card title={t("fleet.page.title")} headingLevel={1}>
          <ErrorState error={error} onRetry={onRetry}>
            <p className={styles.hint}>{t("fleet.record.refreshRequired")}</p>
          </ErrorState>
        </Card>
      ) : (
        <CardSkeleton />
      )}
    </section>
  );
}
