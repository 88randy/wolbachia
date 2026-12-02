import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { DataTable } from "../../data-table/DataTable";
import { pageTableData } from "../../data-table/table-data";
import type { DataTableColumn } from "../../data-table/table-types";
import type { OverflowAction } from "../../components/templates/OverflowMenu";
import { useTableUrlState } from "../../data-table/use-table-url-state";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { EmptyValue } from "../../ui/EmptyValue";
import { useLabScope } from "../use-lab-scope";
import { LabDialog } from "./LabDialog";
import { LAB_TABLE, PCR_MANAGE, labsOptions } from "./pcr-api";
import type { ExternalLab } from "./pcr-api";
import { useLabToggle } from "./use-lab-toggle";

const COLUMNS: DataTableColumn<ExternalLab>[] = [
  {
    id: "name",
    headerKey: "pcr.labs.name",
    cell: (row) => <span className="font-semibold">{row.name}</span>,
  },
  { id: "contact", headerKey: "pcr.labs.contact", cell: (row) => row.contact || <EmptyValue /> },
  { id: "address", headerKey: "pcr.labs.address", cell: (row) => row.address || <EmptyValue /> },
  {
    id: "active",
    headerKey: "pcr.col.status",
    cell: (row) => (
      <StatusBadge domain="externalLab" state={row.is_active ? "active" : "inactive"} />
    ),
  },
];

/** The row menu: edit, and deactivate/activate (labs are never deleted). */
function useLabMenu(onEdit: (lab: ExternalLab) => void) {
  const { t } = useTranslation();
  const toggle = useLabToggle();
  if (!useCan()(PCR_MANAGE)) return undefined;
  return (row: ExternalLab): OverflowAction[] => [
    {
      id: "edit",
      label: t("pcr.labs.edit"),
      onSelect: () => {
        onEdit(row);
      },
    },
    {
      id: "toggle",
      label: t(row.is_active ? "pcr.labs.deactivate" : "pcr.labs.activate"),
      destructive: row.is_active,
      onSelect: () => {
        toggle.mutate(row);
      },
    },
  ];
}

function NewLab() {
  const { t } = useTranslation();
  if (!useCan()(PCR_MANAGE)) return null;
  return (
    <LabDialog
      trigger={<Button leadingIcon={<Plus aria-hidden="true" />}>{t("pcr.labs.new")}</Button>}
    />
  );
}

/** Catalog of external laboratories of the organization: created and deactivated, never deleted. */
export function PcrLabsPage() {
  const { t } = useTranslation();
  const controller = useTableUrlState(LAB_TABLE);
  const query = useQuery(labsOptions(useLabScope(), controller.state.page));
  const [editing, setEditing] = useState<ExternalLab>();
  return (
    <ListPage
      title={t("pcr.labs.title")}
      description={t("pcr.labs.description")}
      actions={<NewLab />}
    >
      <DataTable
        density="compact"
        caption={t("pcr.labs.title")}
        columns={COLUMNS}
        getRowId={(row) => row.id}
        controller={controller}
        data={pageTableData(query, controller.state.page, LAB_TABLE.pageSize)}
        rowMenu={useLabMenu(setEditing)}
      />
      <EditLab
        key={editing?.id ?? "none"}
        lab={editing}
        onClose={() => {
          setEditing(undefined);
        }}
      />
    </ListPage>
  );
}

/** The edit dialog opened from a row menu (it has no trigger of its own). */
function EditLab({ lab, onClose }: { lab: ExternalLab | undefined; onClose: () => void }) {
  return (
    <LabDialog
      trigger={<span hidden />}
      lab={lab}
      open={lab !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onSaved={onClose}
    />
  );
}
