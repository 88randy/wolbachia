import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { DialogFooter } from "../ui/DialogFooter";
import { InlineNotice } from "../ui/InlineNotice";
import { AdminFormFields } from "./AdminFormFields";
import { CredentialReveal } from "./CredentialReveal";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { useAddAdminForm } from "./use-add-admin-form";
import type { AddAdminForm } from "./use-add-admin-form";

function CreatedAdmin(props: {
  created: { username: string; password: string | null };
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <CredentialReveal
        username={props.created.username}
        temporaryPassword={props.created.password}
      />
      <DialogFooter>
        <Button onClick={props.onFinish}>{t("common.actions.finish")}</Button>
      </DialogFooter>
    </div>
  );
}

function AdminForm({ model, onCancel }: { model: AddAdminForm; onCancel: () => void }) {
  const { t } = useTranslation();
  const { action, canSubmit } = model;
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSubmit || action.isBusy) return;
        action.submit(model.form, (result) => {
          model.setCreated({ username: result.username, password: result.temporary_password });
        });
      }}
    >
      <AdminFormFields model={model} />
      {action.hasFailed && !model.isTaken && (
        <InlineNotice tone="critical">{t("platform.common.failed")}</InlineNotice>
      )}
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" loading={action.isBusy} aria-disabled={!canSubmit || undefined}>
          {t("platform.action.addAdmin")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function AddAdminTrigger() {
  const { t } = useTranslation();
  return (
    <Button size="sm" variant="secondary" leadingIcon={<UserPlus aria-hidden="true" />}>
      {t("platform.action.addAdmin")}
    </Button>
  );
}

/** A new admin account; a temporary password is shown once inside the dialog. */
export function AddAdminDialog({ organization }: { organization: PlatformOrganizationDetail }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const model = useAddAdminForm(organization);
  const close = () => {
    setIsOpen(false);
    model.reset();
  };
  return (
    <Dialog
      trigger={<AddAdminTrigger />}
      title={t("platform.admin.title")}
      description={t("platform.admin.description")}
      open={isOpen}
      onOpenChange={(next) => {
        setIsOpen(next);
        if (!next) model.reset();
      }}
    >
      {model.created ? (
        <CreatedAdmin created={model.created} onFinish={close} />
      ) : (
        <AdminForm model={model} onCancel={close} />
      )}
    </Dialog>
  );
}
