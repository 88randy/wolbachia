import { ApiError } from "@wolbachia/api-client";
import { CloudOff } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { tableErrorKey } from "../data-table/table-error";
import { Button } from "./Button";
import { StateFrame } from "./StateFrame";
import styles from "./ui.module.css";
interface ErrorStateProps {
  /** The failure: its message key and API code are derived from it. */
  error?: unknown;
  message?: string;
  code?: string;
  requestId?: string;
  onRetry: () => void;
  /** A second way out next to Retry (e.g. "First page"). */
  children?: ReactNode;
}
/** The one error state: blameless message, Retry, extra actions, and expandable details. */
export function ErrorState({
  error,
  message,
  code,
  requestId,
  onRetry,
  children,
}: ErrorStateProps) {
  const { t } = useTranslation();
  const apiCode = code ?? (error instanceof ApiError ? error.code : undefined);
  const text = message ?? t(error === undefined ? "ui.states.loadError" : tableErrorKey(error));
  return (
    <StateFrame role="alert" tone="critical" icon={CloudOff} message={text}>
      <Button variant="secondary" onClick={onRetry}>
        {t("common.actions.retry")}
      </Button>
      {children}
      {(apiCode !== undefined || requestId !== undefined) && (
        <ErrorDetails code={apiCode} requestId={requestId} />
      )}
    </StateFrame>
  );
}

function ErrorDetails({ code, requestId }: { code?: string; requestId?: string }) {
  const { t } = useTranslation();
  return (
    <details className={styles.details}>
      <summary>{t("ui.actions.details")}</summary>
      <dl>
        <dt>{t("ui.details.code")}</dt>
        <dd>{code}</dd>
        <dt>{t("ui.details.requestId")}</dt>
        <dd>{requestId}</dd>
      </dl>
    </details>
  );
}
