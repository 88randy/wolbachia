import { StatusBadge } from "@/components/kit/StatusBadge";
import type { TFunction } from "i18next";
import { Button } from "../../ui/Button";
import type { DataTableColumn } from "../../data-table/table-types";
import type { IncidentType, UnconfiguredType } from "./incident-types-query";
export function typeNameColumn(edit: (code: string) => void): DataTableColumn<IncidentType> {
  return {
    id: "code",
    headerKey: "incidentTypes.column.type",
    cell: (item) => (
      <Button
        id={`type-edit-${item.code}`}
        variant="ghost"
        onClick={() => {
          edit(item.code);
        }}
      >
        {item.label}
      </Button>
    ),
  };
}
export function typeSeverityColumn(): DataTableColumn<IncidentType> {
  return {
    id: "severity",
    headerKey: "incidentTypes.field.severity",
    cell: (item) => <StatusBadge domain="incidentSeverity" state={item.severity} />,
  };
}
export function typeSupervisorColumn(t: TFunction): DataTableColumn<IncidentType> {
  return {
    id: "supervisor",
    headerKey: "incidentTypes.field.supervisor",
    cell: (item) => item.supervisor_display ?? t("incidentTypes.owner.unavailable"),
  };
}
export function typeSlaColumn(language: string): DataTableColumn<IncidentType> {
  return {
    id: "supervisor_sla_seconds",
    headerKey: "incidentTypes.field.supervisorSla",
    align: "end",
    cell: (item) => new Intl.NumberFormat(language).format(item.supervisor_sla_seconds),
  };
}
export function typeStateColumn(): DataTableColumn<IncidentType> {
  return {
    id: "is_active",
    headerKey: "incidentTypes.field.active",
    cell: (item) => (
      <StatusBadge
        domain="incidentType"
        state={item.is_other ? "protected" : item.is_active ? "active" : "inactive"}
      />
    ),
  };
}
export function unconfiguredNameColumn(
  configure: (code: string) => void,
): DataTableColumn<UnconfiguredType> {
  return {
    id: "code",
    headerKey: "incidentTypes.column.type",
    cell: (item) => (
      <Button
        id={`type-configure-${item.code}`}
        variant="ghost"
        onClick={() => {
          configure(item.code);
        }}
      >
        {item.label}
      </Button>
    ),
  };
}
