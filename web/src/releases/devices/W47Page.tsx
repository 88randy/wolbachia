import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { useCan } from "../../session/use-can";
import { Button } from "../../ui/Button";
import { PERMIT_MANAGE } from "../permits/permissions";
import { BulkDevicesDialog } from "./bulk/BulkDevicesDialog";
import { DeviceQuickView } from "./DeviceQuickView";
import { DeviceStatusDialog } from "./DeviceStatusDialog";
import { DevicesTable } from "./DevicesTable";
import type { ReleaseDevice } from "./devices-query";
import { useDevicesQuery } from "./use-devices-query";

function BulkAction() {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("releases.bulk.action")}
      </Button>
      {isOpen && (
        <BulkDevicesDialog
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/**
 * W47, release devices on the list template: the inventory by status with source lot and
 * conditions. Changing a status or registering devices needs `permit.manage`; without it the
 * actions are hidden.
 */
export function W47Page() {
  const { t } = useTranslation();
  const canManage = useCan()(PERMIT_MANAGE);
  const { controller, query } = useDevicesQuery();
  const [editing, setEditing] = useState<ReleaseDevice>();
  const change = canManage ? setEditing : undefined;
  const close = () => {
    setEditing(undefined);
  };
  const rows = query.data?.results ?? [];
  return (
    <ListPage
      title={t("releases.devices.title")}
      actions={canManage && <BulkAction />}
      quickView={<DeviceQuickView rows={rows} isLoading={query.isLoading} onChange={change} />}
    >
      <DevicesTable controller={controller} query={query} onChange={change} />
      {editing !== undefined && (
        <DeviceStatusDialog device={editing} onClose={close} onSaved={close} />
      )}
    </ListPage>
  );
}
