import { unwrap } from "@wolbachia/api-client";
import { CirclePause, CirclePlay } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/ui/textarea";
import { FormDialog } from "../regulatory/FormDialog";
import { useMe } from "../session/use-me";
import { Button } from "../ui/Button";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { usePlatformAction, usePlatformScope } from "./use-platform";

interface OrganizationProps {
  organization: PlatformOrganizationDetail;
}

function useSuspendAction({ organization }: OrganizationProps) {
  const { client } = usePlatformScope();
  const isSuspending = organization.is_active;
  return usePlatformAction({
    successKey: isSuspending ? "platform.toast.suspended" : "platform.toast.reactivated",
    run: async (text: string, signal) => {
      const path = { slug: organization.slug };
      const body = { reason: text };
      return unwrap(
        isSuspending
          ? await client.POST("/api/v1/platform/organizations/{slug}/suspend/", {
              params: { path },
              body,
              signal,
            })
          : await client.POST("/api/v1/platform/organizations/{slug}/reactivate/", {
              params: { path },
              body,
              signal,
            }),
      );
    },
  });
}

function SuspendTrigger({ isSuspending }: { isSuspending: boolean }) {
  const { t } = useTranslation();
  return (
    <Button
      variant={isSuspending ? "secondary" : "primary"}
      leadingIcon={
        isSuspending ? <CirclePause aria-hidden="true" /> : <CirclePlay aria-hidden="true" />
      }
    >
      {t(isSuspending ? "platform.action.suspend" : "platform.action.reactivate")}
    </Button>
  );
}

function ReasonField(props: { value: string; minimum: number; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="platform-reason" className="text-xs font-semibold text-ink-2">
        {t("platform.field.reason")}
      </label>
      <Textarea
        id="platform-reason"
        value={props.value}
        maxLength={1000}
        required
        aria-describedby="platform-reason-hint"
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
      <p id="platform-reason-hint" className="m-0 text-xs text-ink-3">
        {t("platform.field.reasonHint", { min: props.minimum })}
      </p>
    </div>
  );
}

/** Suspend (or reactivate) with a required reason; nothing is deleted. */
export function SuspendDialog({ organization }: OrganizationProps) {
  const { t } = useTranslation();
  const minimum = useMe().limits.void_reason_min_length;
  const [reason, setReason] = useState("");
  const isSuspending = organization.is_active;
  const action = useSuspendAction({ organization });
  const verb = isSuspending ? "suspend" : "reactivate";
  return (
    <FormDialog
      trigger={<SuspendTrigger isSuspending={isSuspending} />}
      title={t(isSuspending ? "platform.suspend.title" : "platform.reactivate.title")}
      description={t(`platform.${verb}.consequence`, { name: organization.name })}
      submitLabel={t(isSuspending ? "platform.action.suspend" : "platform.action.reactivate")}
      destructive={isSuspending}
      canSubmit={reason.trim().length >= minimum}
      isBusy={action.isBusy}
      hasFailed={action.hasFailed}
      onReset={() => {
        setReason("");
        action.reset();
      }}
      onSubmit={(close) => {
        action.submit(reason.trim(), close);
      }}
    >
      <ReasonField value={reason} minimum={minimum} onChange={setReason} />
    </FormDialog>
  );
}
