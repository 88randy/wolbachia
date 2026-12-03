import { useTranslation } from "react-i18next";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { SavedStatus } from "./SavedStatus";
import { ScopeDialog } from "./ScopeDialog";
import { CopyProfileDialog } from "./CopyProfileDialog";
import { useRolesTable } from "./use-roles-table";
function CopyDialog({ table }: { table: ReturnType<typeof useRolesTable> }) {
  const { i18n } = useTranslation();
  if (!table.copying) return null;
  return (
    <CopyProfileDialog
      profile={table.copying}
      name={i18n.language === "en" ? table.copying.label_en : table.copying.label_es}
      onClose={table.closeCopy}
      onCopied={table.copied}
    />
  );
}

/** W65 profiles: the permission matrix; scope and copy are saved from their dialogs. */
export function RolesTable() {
  const { t } = useTranslation();
  const table = useRolesTable();
  return (
    <>
      <FilterBar controller={table.controller} actions={<SavedStatus isSaved={table.isSaved} />} />
      <DataTable
        density="compact"
        caption={t("orgAdmin.roles.title")}
        columns={table.columns}
        getRowId={(profile) => profile.id}
        controller={table.controller}
        data={table.rows}
      />
      {table.editing && (
        <ScopeDialog
          target={{ kind: "role", record: table.editing }}
          codes={table.codes}
          returnFocusId={table.returnFocusId}
          onClose={table.close}
          onSaved={table.saved}
        />
      )}
      <CopyDialog table={table} />
    </>
  );
}
