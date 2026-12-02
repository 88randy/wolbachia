import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FormSheet } from "../../components/kit/FormSheet";
import { ListPage } from "../../components/kit/ListPage";
import { DataTable } from "../../data-table/DataTable";
import { FilterBar } from "../../data-table/FilterBar";
import { pageTableData } from "../../data-table/table-data";
import { Button } from "../../ui/Button";
import { TYPE_PAGE_SIZE } from "./incident-types-query";
import { visibleTypeQuery } from "./type-access";
import { useTypeColumns } from "./type-columns";
import { TypeSelection } from "./TypeSelection";
import { UnconfiguredTypes } from "./UnconfiguredTypes";
import { useW06 } from "./use-w-06";

type Controller = ReturnType<typeof useW06>;

/** The type being created or edited lives in the URL (`?create=1`, `?editor=<code>`). */
function TypeSheet({ controller }: { controller: Controller }) {
  const { t } = useTranslation();
  const isOpen =
    controller.isCreating || controller.editor !== "" || controller.configurationCode !== "";
  return (
    <FormSheet
      title={t(controller.isCreating ? "incidentTypes.page.create" : "incidentTypes.form.label")}
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) controller.close();
      }}
    >
      {isOpen && <TypeSelection controller={controller} />}
    </FormSheet>
  );
}

function TypesTable({ controller }: { controller: Controller }) {
  const { t } = useTranslation();
  return (
    <DataTable
      density="compact"
      caption={t("incidentTypes.page.title")}
      columns={useTypeColumns(controller.edit)}
      getRowId={(item) => item.id}
      controller={controller.controller}
      data={pageTableData(
        visibleTypeQuery(controller.query),
        controller.controller.state.page,
        TYPE_PAGE_SIZE,
      )}
    />
  );
}

/** W64 incident types: the server list, the types still to configure and the editor panel. */
export function IncidentTypesScreen() {
  const { t } = useTranslation();
  const controller = useW06();
  return (
    <ListPage
      title={t("incidentTypes.page.title")}
      description={t("hub.settings.incidentTypes")}
      actions={
        <Button
          id="type-create"
          leadingIcon={<Plus aria-hidden="true" />}
          onClick={controller.create}
        >
          {t("incidentTypes.page.create")}
        </Button>
      }
    >
      <FilterBar controller={controller.controller} />
      <TypesTable controller={controller} />
      <UnconfiguredTypes scope={controller.scope} configure={controller.configure} />
      <TypeSheet controller={controller} />
    </ListPage>
  );
}
