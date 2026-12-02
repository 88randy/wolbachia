import type { SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { FormFooter } from "../components/kit/FormFooter";
import { FormLayout } from "../components/kit/FormLayout";
import { Button } from "../ui/Button";
import { InlineNotice } from "../ui/InlineNotice";
import { NewUserFields } from "./NewUserFields";
import { TemporaryPasswordPanel } from "./TemporaryPasswordPanel";
import { useNewUser } from "./use-new-user";

type Flow = ReturnType<typeof useNewUser>;

function ResultActions({ flow, onClose }: { flow: Flow; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-end gap-2">
      {!flow.isAssigned && (
        <Button loading={flow.writer.isBusy} onClick={() => void flow.retry()}>
          {t("users.new.retry")}
        </Button>
      )}
      <Button variant="secondary" disabled={flow.writer.isBusy} onClick={onClose}>
        {t("users.new.close")}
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
function NewUserResult({ flow, onClose }: { flow: Flow; onClose: () => void }) {
  const { t } = useTranslation();
  const { writer, created, isAssigned } = flow;
  return (
    <div className="flex flex-col gap-4 px-6 py-6">
      <ResultNotice flow={flow} />
      {isAssigned && created && <TemporaryPasswordPanel userId={created.id} />}
      {!isAssigned && writer.error && (
        <InlineNotice tone="critical">{t(writer.error)}</InlineNotice>
      )}
      <ResultActions flow={flow} onClose={onClose} />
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
  if (flow.created) return <NewUserResult flow={flow} onClose={onClose} />;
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
      footer={<NewUserFooter flow={flow} onClose={onClose} />}
    >
      <NewUserFields form={form} />
    </FormLayout>
  );
}
