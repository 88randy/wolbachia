import { unwrap } from "@wolbachia/api-client";
import { Building } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../forms/TextField";
import { FormDialog } from "../regulatory/FormDialog";
import { Button } from "../ui/Button";
import { fieldCode } from "./platform-field-code";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { usePlatformAction, usePlatformScope } from "./use-platform";

interface OrganizationProps {
  organization: PlatformOrganizationDetail;
}

function useAddCenter({ organization }: OrganizationProps) {
  const { client } = usePlatformScope();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const action = usePlatformAction({
    successKey: "platform.toast.centerAdded",
    run: async (body: { code: string; name: string }, signal) =>
      unwrap(
        await client.POST("/api/v1/platform/organizations/{slug}/centers/", {
          params: { path: { slug: organization.slug } },
          body,
          signal,
        }),
      ),
  });
  const reset = () => {
    setCode("");
    setName("");
    action.reset();
  };
  const isTaken = fieldCode(action.error) === "center_code_taken";
  return { code, name, setCode, setName, action, reset, isTaken };
}

function CenterFields({ form }: { form: ReturnType<typeof useAddCenter> }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4 sm:grid-cols-[--spacing(35)_minmax(0,1fr)]">
      <TextField
        id="new-center-code"
        label={t("platform.field.centerCode")}
        value={form.code}
        maxLength={50}
        error={form.isTaken ? t("platform.centers.duplicate") : undefined}
        onChange={(event) => {
          form.setCode(event.target.value.toUpperCase());
        }}
      />
      <TextField
        id="new-center-name"
        label={t("platform.field.centerName")}
        value={form.name}
        maxLength={200}
        onChange={(event) => {
          form.setName(event.target.value);
        }}
      />
    </div>
  );
}

export function AddCenterDialog({ organization }: OrganizationProps) {
  const { t } = useTranslation();
  const form = useAddCenter({ organization });
  const { code, name, action } = form;
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="secondary" leadingIcon={<Building aria-hidden="true" />}>
          {t("platform.action.addCenter")}
        </Button>
      }
      title={t("platform.center.title")}
      description={t("platform.center.description")}
      submitLabel={t("platform.action.addCenter")}
      canSubmit={/^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/.test(code) && name.trim() !== ""}
      isBusy={action.isBusy}
      hasFailed={action.hasFailed && !form.isTaken}
      onReset={form.reset}
      onSubmit={(close) => {
        action.submit({ code: code.trim(), name: name.trim() }, close);
      }}
    >
      <CenterFields form={form} />
    </FormDialog>
  );
}
