/* eslint-disable max-lines-per-function -- presentational JSX of a screen; splitting it into one-use fragments would hurt readability. */
import { unwrap } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { CalendarPlus, Play, Send } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "../../ui/Button";
import { FormDialog } from "../FormDialog";
import type { ArcoRow } from "../reg-queries";
import { useRegAction } from "../use-reg-action";
import { useRegScope } from "../use-reg-list";
import { arcoFailure } from "./arco-failure";

export type ReasonKind = "start" | "respond" | "extend";

interface Copy {
  trigger: MessageKey;
  title: MessageKey;
  description: MessageKey;
  label: MessageKey;
  submit: MessageKey;
  done: MessageKey;
}

const COPY: Readonly<Record<ReasonKind, Copy>> = {
  start: {
    trigger: "regulatory.arco.start",
    title: "regulatory.arco.startTitle",
    description: "regulatory.arco.startDescription",
    label: "regulatory.arco.startReason",
    submit: "regulatory.arco.startSubmit",
    done: "regulatory.arco.started",
  },
  respond: {
    trigger: "regulatory.arco.respond",
    title: "regulatory.arco.respondTitle",
    description: "regulatory.arco.respondDescription",
    label: "regulatory.arco.respondReason",
    submit: "regulatory.arco.respondSubmit",
    done: "regulatory.arco.responded",
  },
  extend: {
    trigger: "regulatory.arco.extend",
    title: "regulatory.arco.extendTitle",
    description: "regulatory.arco.extendDescription",
    label: "regulatory.arco.extendJustification",
    submit: "regulatory.arco.extendSubmit",
    done: "regulatory.arco.extendedDone",
  },
};

function Icon({ kind }: { kind: ReasonKind }) {
  if (kind === "start") return <Play aria-hidden="true" />;
  return kind === "respond" ? <Send aria-hidden="true" /> : <CalendarPlus aria-hidden="true" />;
}

/** The ARCO commands that need a written reason: communicate the response, extend a deadline. */
export function ArcoReasonDialog({ row, kind }: { row: ArcoRow; kind: ReasonKind }) {
  const { t } = useTranslation();
  const { client } = useRegScope();
  const [text, setText] = useState("");
  const copy = COPY[kind];
  const action = useRegAction({
    successKey: copy.done,
    run: async (reason: string, signal) => {
      const params = { path: { id: row.id } };
      if (kind !== "extend")
        return unwrap(
          await client.POST("/api/v1/arco-requests/{id}/transition/", {
            params,
            body: { status: kind === "start" ? "in_progress" : "responded", reason },
            signal,
          }),
        );
      return unwrap(
        await client.POST("/api/v1/arco-requests/{id}/extend/", {
          params,
          body: {
            stage: row.active_stage === "fulfilment" ? "fulfilment" : "response",
            justification: reason,
          },
          signal,
        }),
      );
    },
  });
  const failure = arcoFailure(action.error);
  const fieldId = `arco-${kind}-${row.id}`;
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="ghost" leadingIcon={<Icon kind={kind} />}>
          {t(copy.trigger)}
        </Button>
      }
      title={t(copy.title)}
      description={t(copy.description)}
      submitLabel={t(copy.submit)}
      canSubmit={text.trim() !== ""}
      isBusy={action.isBusy}
      hasFailed={action.hasFailed}
      {...(failure ? { failure: t(failure.key, failure.params) } : {})}
      onReset={() => {
        setText("");
        action.reset();
      }}
      onSubmit={(close) => {
        action.submit(text.trim(), close);
      }}
    >
      <p className="m-0 text-sm font-semibold text-ink">{row.requester_reference}</p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fieldId} className="text-xs font-semibold text-ink-2">
          {t(copy.label)}
        </label>
        <Textarea
          id={fieldId}
          value={text}
          maxLength={4000}
          required
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </div>
    </FormDialog>
  );
}
