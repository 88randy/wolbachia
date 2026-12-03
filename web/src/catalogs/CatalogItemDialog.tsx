import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { FormSection } from "../components/kit/FormSection";
import { FormSheet, useFormSheetClose, useFormSheetDirty } from "../components/kit/FormSheet";
import { FormAlert } from "../forms/FormAlert";
import { Button } from "../ui/Button";
import { CatalogFormFields } from "./CatalogFormFields";
import { useCatalogForm } from "./use-catalog-form";
import type { CatalogEditor } from "./use-catalog-editor";
import type { CatalogItem } from "./catalogs-query";

function ItemFooter({ isBusy, onCancel }: { isBusy: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <FormFooter>
      <Button variant="secondary" disabled={isBusy} onClick={onCancel}>
        {t("common.actions.cancel")}
      </Button>
      <Button
        type="submit"
        disabled={isBusy}
        loading={isBusy}
        aria-label={isBusy ? t("catalogs.form.busy") : undefined}
      >
        {t("catalogs.form.save")}
      </Button>
    </FormFooter>
  );
}

interface ItemFormProps {
  editor: CatalogEditor;
  item?: CatalogItem;
  title: string;
  onCancel: () => void;
}

function ItemForm({ editor, item, title, onCancel }: ItemFormProps) {
  const { t } = useTranslation();
  const state = useCatalogForm(editor, item);
  const isBusy = editor.write.isBusy;
  useFormSheetDirty(state.form.formState.isDirty);
  const close = useFormSheetClose(onCancel);
  return (
    <FormLayout
      label={title}
      surface="plain"
      onSubmit={state.onSubmit}
      notices={
        state.error && (
          <FormAlert
            id="catalog-form-error"
            title={t("errors.api.validation")}
            text={t(state.error)}
          />
        )
      }
      footer={<ItemFooter isBusy={isBusy} onCancel={close} />}
    >
      <FormSection title={title}>
        <CatalogFormFields form={state.form} isCreate={item === undefined} isBusy={isBusy} />
      </FormSection>
    </FormLayout>
  );
}

/** W63 create/edit item in the list's side panel; a stale answer leaves its draft untouched. */
export function CatalogItemDialog({ editor, item }: { editor: CatalogEditor; item?: CatalogItem }) {
  const { t } = useTranslation();
  const isBusy = editor.write.isBusy;
  const title = t(item ? "catalogs.form.edit" : "catalogs.form.create");
  const cancel = () => {
    editor.setDialog(null);
  };
  return (
    <FormSheet
      title={title}
      open
      onOpenChange={(open) => {
        // A pending write keeps the panel: closing it would hide its outcome.
        if (!open && !isBusy) cancel();
      }}
    >
      <ItemForm editor={editor} item={item} title={title} onCancel={cancel} />
    </FormSheet>
  );
}
