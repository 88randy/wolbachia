import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPage } from "../components/kit/ListPage";
import { useCan } from "../session/use-can";
import { Button } from "../ui/Button";
import { useToast } from "../ui/toast-context";
import { FormSheet } from "../components/kit/FormSheet";
import { CreateMotorcycleForm } from "./CreateMotorcycleForm";
import { FleetTable } from "./FleetTable";
import { MOTORCYCLE_MANAGE } from "./permissions";

/** "Alta de moto" and its side panel; the draft exists only while the panel is open. */
function CreateAction() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [isOpen, setOpen] = useState(false);
  const title = t("fleet.create.title");
  return (
    <FormSheet
      title={title}
      trigger={<Button>{title}</Button>}
      open={isOpen}
      onOpenChange={setOpen}
    >
      {isOpen && (
        <CreateMotorcycleForm
          onCreated={() => {
            setOpen(false);
            showToast({ message: t("fleet.action.saved"), tone: "success" });
          }}
        />
      )}
    </FormSheet>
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
