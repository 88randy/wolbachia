import { useIsFetching } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useDelayedFlag } from "../ui/use-delayed-flag";
import styles from "./RefreshIndicator.module.css";

const isNewData = (query: { state: { data: unknown } }) => query.state.data === undefined;

/**
 * A request for something not yet loaded (a first load, a new filter or page) shows this thin bar
 * once it takes long. A background revalidation of data already in the cache shows nothing: what
 * is on screen stays and nobody waits for it.
 */
export function RefreshIndicator() {
  const { t } = useTranslation();
  const refreshing = useIsFetching({ predicate: isNewData });
  const isShown = useDelayedFlag(refreshing > 0);
  return (
    <div aria-live="polite" className={styles.region}>
      {isShown && (
        <>
          <span className={styles.bar} aria-hidden="true" />
          <span className={styles.label}>{t("refresh.background.label")}</span>
        </>
      )}
    </div>
  );
}
