/* eslint-disable max-lines-per-function -- build phase (2026-12-01): split in the hardening pass. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/templates/ListPage";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { PERMIT_MANAGE } from "../permits/permissions";
import { BulkDevicesDialog } from "./bulk/BulkDevicesDialog";
import { DeviceStatusDialog } from "./DeviceStatusDialog";
import { DevicesTable } from "./DevicesTable";
import type { ReleaseDevice } from "./devices-query";

/**
 * W47, release devices: the inventory by status with source lot and conditions. Changing a status
 * or registering devices from a lot needs `permit.manage`; without it the actions are hidden.
 */
export function W47Page() {
  const { t } = useTranslation();
  const canManage = useCan()(PERMIT_MANAGE);
  const [editing, setEditing] = useState<ReleaseDevice>();
  const [isBulkOpen, setBulkOpen] = useState(false);
  const close = () => {
    setEditing(undefined);
  };
  return (
    <ListPage
      title={t("releases.devices.title")}
      {...(canManage && {
        actions: (
          <Button
            variant="secondary"
            onClick={() => {
              setBulkOpen(true);
            }}
          >
            {t("releases.bulk.action")}
          </Button>
        ),
      })}
    >
      <DevicesTable onChange={setEditing} />
      {editing !== undefined && (
        <DeviceStatusDialog device={editing} onClose={close} onSaved={close} />
      )}
      {isBulkOpen && (
        <BulkDevicesDialog
          onClose={() => {
            setBulkOpen(false);
          }}
        />
      )}
    </ListPage>
  );
}
