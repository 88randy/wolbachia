import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { useFormSheetClose, useFormSheetDirty } from "../components/kit/FormSheet";
import { useChangedFrom } from "../forms/use-changed-from";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { NewUserFields } from "./NewUserFields";
import { TemporaryPasswordPanel } from "./TemporaryPasswordPanel";
import { useNewUser } from "./use-new-user";

type Flow = ReturnType<typeof useNewUser>;

/** A partial creation offers a retry; closing is the panel's own close button. */
function ResultActions({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  if (flow.isAssigned) return null;
  return (
    <div className="flex justify-end">
      <Button loading={flow.writer.isBusy} onClick={() => void flow.retry()}>
        {t("users.new.retry")}
      </Button>
    </div>
  );
}

function ResultNotice({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const name = flow.created?.display_name ?? "";
  if (!flow.isAssigned)
    return (
      <InlineNotice tone="warning">
        <p role="alert">{t("users.new.partial", { name })}</p>
      </InlineNotice>
    );
  return (
    <InlineNotice tone="success">
      <p role="status">{t("users.new.created", { name })}</p>
      <p>{t("users.new.assigned")}</p>
    </InlineNotice>
  );
}

/** After creating: assigned (offer a temporary password) or partial (retry the assignment). */
function NewUserResult({ flow }: { flow: Flow }) {
  const { t } = useTranslation();
  const { writer, created, isAssigned } = flow;
  return (
    <div className="flex flex-col gap-4 px-6 py-6">
      <ResultNotice flow={flow} />
      {isAssigned && created && <TemporaryPasswordPanel userId={created.id} />}
      {!isAssigned && writer.error && (
        <InlineNotice tone="critical">{t(writer.error)}</InlineNotice>
      )}
      <ResultActions flow={flow} />
    </div>
  );
}

function NewUserFooter({ flow, onClose }: { flow: Flow; onClose: () => void }) {
  const { t } = useTranslation();
  const { form, writer } = flow;
  const isReady = form.isComplete && form.hasScope;
  return (
    <FormFooter status={form.hasScope ? undefined : t("users.new.scopeRequired")}>
      <Button variant="secondary" disabled={writer.isBusy} onClick={onClose}>
        {t("common.actions.cancel")}
      </Button>
      <Button type="submit" loading={writer.isBusy} aria-disabled={!isReady || undefined}>
        {t("users.new.submit")}
      </Button>
    </FormFooter>
  );
}

/** W48 "Nuevo usuario" (inside the list's side panel): login, profile and scope, then a password. */
export function NewUserDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const flow = useNewUser();
  const isChanged = useChangedFrom(flow.form.values);
  useFormSheetDirty(isChanged && !flow.created);
  const close = useFormSheetClose(onClose);
  if (flow.created) return <NewUserResult flow={flow} />;
  const { form, writer } = flow;
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (event.target !== event.currentTarget) return;
    if (form.isComplete && form.hasScope && !writer.isBusy) void flow.submit();
  };
  return (
    <FormLayout
      label={t("users.new.title")}
      surface="plain"
      onSubmit={submit}
      notices={writer.error && <InlineNotice tone="critical">{t(writer.error)}</InlineNotice>}
      footer={<NewUserFooter flow={flow} onClose={close} />}
    >
      <NewUserFields form={form} />
    </FormLayout>
  );
}
