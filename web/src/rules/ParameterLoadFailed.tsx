import { ApiError } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../ui/ErrorState";
import { tableErrorKey } from "../data-table/table-error";
import { PageShell } from "../components/kit/PageShell";
export function ParameterLoadFailed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <PageShell>
      <ErrorState
        message={t(tableErrorKey(error))}
        onRetry={onRetry}
        code={error instanceof ApiError ? error.code : undefined}
      />
    </PageShell>
  );
}
