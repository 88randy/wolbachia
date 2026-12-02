import { useTranslation } from "react-i18next";
import { PageHeader } from "../components/kit/PageHeader";
import { PageShell } from "../components/kit/PageShell";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";

/** A custody context that is invalid, unavailable or read-only: the page says so and how to go on. */
export function InventoryContextNotice({
  state,
  onRetry,
}: {
  state: "invalid" | "unavailable" | "readonly";
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <PageShell>
      <PageHeader title={t(`inventory.context.${state}Title`)} />
      <InlineNotice
        tone={state === "readonly" ? "info" : "warning"}
        action={
          onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t("inventory.action.refresh")}
            </Button>
          )
        }
      >
        <p role={state === "readonly" ? "status" : "alert"} className="m-0">
          {t(`inventory.context.${state}`)}
        </p>
      </InlineNotice>
    </PageShell>
  );
}
