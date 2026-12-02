import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { useRegList } from "../../regulatory/use-reg-list";
import { useCan } from "../../session/use-can";
import { API_KEY_MANAGE, API_KEY_TABLE, apiKeyOptions } from "./api-keys-queries";
import type { ApiKeyRow } from "./api-keys-queries";
import { ApiKeyCreateSheet } from "./ApiKeyCreateSheet";
import { ApiKeyRevokeDialog } from "./ApiKeyRevokeDialog";
import { ApiKeySecretDialog } from "./ApiKeySecretDialog";
import type { CreatedKey } from "./ApiKeySecretDialog";
import { useApiKeyColumns } from "./use-api-key-columns";

const isRevocable = (row: ApiKeyRow) => row.status === "active" || row.status === "scheduled";

function ApiKeysTable({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const { controller, data } = useRegList(API_KEY_TABLE, apiKeyOptions);
  return (
    <>
      <FilterBar controller={controller} />
      <DataTable
        density="compact"
        caption={t("apiKeys.title")}
        columns={useApiKeyColumns()}
        getRowId={(row) => row.id}
        controller={controller}
        data={data}
        rowActions={
          canManage
            ? (row) => (isRevocable(row) ? <ApiKeyRevokeDialog row={row} /> : null)
            : undefined
        }
      />
    </>
  );
}

/** W66: one key per institution. The secret is shown once, in the dialog after creating it. */
export function ApiKeysPage() {
  const { t } = useTranslation();
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const canManage = useCan()(API_KEY_MANAGE);
  return (
    <ListPage
      title={t("apiKeys.title")}
      description={t("apiKeys.description")}
      actions={canManage ? <ApiKeyCreateSheet onCreated={setCreated} /> : undefined}
    >
      <ApiKeysTable canManage={canManage} />
      {created !== null && (
        <ApiKeySecretDialog
          created={created}
          onClose={() => {
            setCreated(null);
          }}
        />
      )}
    </ListPage>
  );
}
