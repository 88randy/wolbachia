import { useTranslation } from "react-i18next";
import type { Fact } from "../../components/kit/FactList";
import { RowQuickView } from "../../components/kit/RowQuickView";
import { StatusBadge } from "../../components/kit/StatusBadge";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { Button } from "../../ui/Button";
import { PermitBlockers } from "../permits/PermitBlockers";
import type { ReleaseDevice } from "./devices-query";

interface Props {
  rows: readonly ReleaseDevice[];
  isLoading: boolean;
  /** "Cambiar estado"; absent without `permit.manage`. */
  onChange?: ((device: ReleaseDevice) => void) | undefined;
}

function useDeviceFacts() {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (row: ReleaseDevice): Fact[] => [
    { id: "center", label: t("permits.detail.center"), value: row.center_code },
    { id: "quadrant", label: t("releases.devices.column.quadrant"), value: row.quadrant_code },
    { id: "lot", label: t("releases.devices.column.lot"), value: row.source_lot_code },
    {
      id: "conditions",
      label: t("releases.devices.column.conditions"),
      value: <PermitBlockers blockers={row.blocked_by} />,
    },
    {
      id: "created",
      label: t("releases.devices.column.created"),
      value: format(row.created_at),
    },
  ];
}

/** The device in `?peek=<code>`: where it is, its source lot and what blocks it (no record page). */
export function DeviceQuickView({ rows, isLoading, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <RowQuickView
      rows={rows}
      isLoading={isLoading}
      kind={t("releases.devices.column.code")}
      codeOf={(row) => row.code}
      status={(row) => <StatusBadge domain="releaseDevice" state={row.status} />}
      facts={useDeviceFacts()}
      {...(onChange && {
        action: (row: ReleaseDevice) => (
          <Button
            variant="secondary"
            onClick={() => {
              onChange(row);
            }}
          >
            {t("releases.devices.changeStatus")}
          </Button>
        ),
      })}
    />
  );
}
