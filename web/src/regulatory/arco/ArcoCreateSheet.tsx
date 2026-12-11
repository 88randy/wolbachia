import { unwrap } from "@wolbachia/api-client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldGrid } from "../../components/kit/FieldGrid";
import { FormSection } from "../../components/kit/FormSection";
import { SheetForm } from "../../components/kit/SheetForm";
import { TextField } from "../../forms/TextField";
import { useChangedFrom } from "../../forms/use-changed-from";
import { useMe } from "../../session/use-me";
import { Button } from "../../ui/Button";
import { SelectMenu } from "../../ui/SelectMenu";
import { Switch } from "../../ui/Switch";
import { FIELD_LABEL_CLASS, FIELD_STACK_CLASS } from "../../ui/control-classes";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";
import { arcoFailure } from "./arco-failure";
import { ARCO_TYPES } from "./arco-types";
import type { ArcoType } from "./arco-types";

interface Draft {
  type: ArcoType | "";
  requester: string;
  assignMe: boolean;
}

const EMPTY: Draft = { type: "", requester: "", assignMe: true };

function useArcoForm() {
  const { client } = useRegScope();
  const me = useMe();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const action = useRegAction({
    successKey: "regulatory.arco.created",
    run: async (input: Draft & { type: ArcoType }, signal) =>
      unwrap(
        await client.POST("/api/v1/arco-requests/", {
          body: {
            request_type: input.type,
            requester_reference: input.requester.trim(),
            owner_id: input.assignMe ? me.user.id : null,
          },
          signal,
        }),
      ),
  });
  const patch = (next: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...next }));
  };
  const reset = () => {
    setDraft(EMPTY);
    action.reset();
  };
  return { draft, patch, action, reset };
}

type ArcoForm = ReturnType<typeof useArcoForm>;

function TypeField({ form }: { form: ArcoForm }) {
  const { t } = useTranslation();
  return (
    <div className={FIELD_STACK_CLASS}>
      <label htmlFor="arco-type" className={FIELD_LABEL_CLASS}>
        {t("regulatory.arco.form.type")}
      </label>
      <SelectMenu
        id="arco-type"
        value={form.draft.type}
        placeholder={t("regulatory.arco.form.type")}
        options={ARCO_TYPES.map((value) => ({ value, label: t(`regulatory.arco.type.${value}`) }))}
        onValueChange={(value) => {
          form.patch({ type: ARCO_TYPES.find((type) => type === value) ?? "" });
        }}
      />
    </div>
  );
}

function RequestSection({ form }: { form: ArcoForm }) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("regulatory.arco.formRequest")}>
      <FieldGrid>
        <TypeField form={form} />
        <TextField
          id="arco-requester"
          label={t("regulatory.arco.form.requester")}
          hint={t("regulatory.arco.form.requesterHint")}
          value={form.draft.requester}
          maxLength={200}
          required
          onChange={(event) => {
            form.patch({ requester: event.target.value });
          }}
        />
        <div className="col-span-full">
          <Switch
            label={t("regulatory.arco.form.assignMe")}
            isOn={form.draft.assignMe}
            onChange={(assignMe) => {
              form.patch({ assignMe });
            }}
          />
        </div>
      </FieldGrid>
    </FormSection>
  );
}

function useFailureText(action: ArcoForm["action"]): string | undefined {
  const { t } = useTranslation();
  const specific = arcoFailure(action.error);
  if (specific) return t(specific.key, specific.params);
  return action.hasFailed ? t("regulatory.common.failed") : undefined;
}

/** W58 "Registrar solicitud" in the list's side panel: type, reference and, optionally, owner. */
export function ArcoCreateSheet() {
  const { t } = useTranslation();
  const form = useArcoForm();
  const { draft } = form;
  const isDirty = useChangedFrom(draft);
  const failure = useFailureText(form.action);
  return (
    <SheetForm
      trigger={
        <Button leadingIcon={<Plus aria-hidden="true" />}>{t("regulatory.arco.new")}</Button>
      }
      title={t("regulatory.arco.new")}
      description={t("regulatory.arco.newDescription")}
      submitLabel={t("regulatory.arco.form.submit")}
      canSubmit={draft.type !== "" && draft.requester.trim() !== ""}
      blockedReason={t("regulatory.arco.formIncomplete")}
      isBusy={form.action.isBusy}
      failure={failure}
      isDirty={isDirty}
      onReset={form.reset}
      onSubmit={(close) => {
        if (draft.type !== "") form.action.submit({ ...draft, type: draft.type }, close);
      }}
    >
      <RequestSection form={form} />
    </SheetForm>
  );
}
