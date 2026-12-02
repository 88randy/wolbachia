import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { useCan } from "../session/use-can";
import { Button } from "../ui/Button";
import { useToast } from "../ui/toast-context";
import { CreateMotorcycleDialog } from "./CreateMotorcycleDialog";
import { FleetTable } from "./FleetTable";
import { MOTORCYCLE_MANAGE } from "./permissions";

/** "Nueva moto" and its dialog; the create draft exists only while the dialog is open. */
function CreateAction() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [isAdding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
  };
  return (
    <>
      <Button
        onClick={() => {
          setAdding(true);
        }}
      >
        {t("fleet.create.title")}
      </Button>
      {isAdding && (
        <CreateMotorcycleDialog
          onClose={close}
          onCreated={() => {
            close();
            showToast({ message: t("fleet.action.saved"), tone: "success" });
          }}
        />
      )}
    </>
  );
}

/** W20 on the list template: the motorcycle list; a row opens its quick view. */
export function FleetList() {
  const { t } = useTranslation();
  const canManage = useCan()(MOTORCYCLE_MANAGE);
  return (
    <ListPage title={t("fleet.page.title")} actions={canManage && <CreateAction />}>
      <FleetTable />
    </ListPage>
  );
}
