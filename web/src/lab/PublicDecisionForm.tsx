import { useId, useState } from "react";
import { ApiError, unwrap } from "@wolbachia/api-client";
import type { Schemas } from "@wolbachia/api-client";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { Select } from "../forms/Select";
import { TextField } from "../forms/TextField";
import { ExportChoice } from "../regulatory/exports/ExportChoice";
import { useToast } from "../ui/toast-context";
import type { LabScope } from "./lab-query";
import type { PublicSubmissionDetail } from "./public-counting-query";
import { PUBLIC_REASON_LABELS } from "./public-counting-labels";
import { PublicWriteForm } from "./PublicWriteForm";
import { usePublicWrite } from "./use-public-write";

type Outcome = "accepted" | "rejected";
type Reason = Schemas["PublicDecisionReasonEnum"];
const OUTCOMES: readonly Outcome[] = ["accepted", "rejected"];
const REJECTIONS: readonly Reason[] = [
  "not_egg_paddle",
  "poor_quality",
  "wrong_marks",
  "personal_data",
  "duplicate",
  "other",
];

function useDecision(scope: LabScope, row: PublicSubmissionDetail) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [outcome, setOutcome] = useState<Outcome>("accepted");
  const [reason, setReason] = useState<Reason>("not_egg_paddle");
  const [note, setNote] = useState("");
  const code: Reason = outcome === "accepted" ? "valid_annotation" : reason;
  const save = usePublicWrite(async () =>
    unwrap(
      await scope.client.POST("/api/v1/public-counting/submissions/{id}/decision/", {
        params: { path: { id: row.id } },
        body: { outcome, reason_code: code, reason: note, expected_revision: row.revision },
      }),
    ),
  );
  const submit = () => {
    if (save.isPending) return;
    save.mutate(undefined, {
      onSuccess: () => {
        showToast({ message: t("publicCounting.review.saved"), tone: "success" });
      },
    });
  };
  return { outcome, setOutcome, reason, setReason, note, setNote, code, save, submit };
}
type DecisionModel = ReturnType<typeof useDecision>;

function failureKey(error: unknown): MessageKey {
  return error instanceof ApiError && error.code === "stale_revision"
    ? "publicCounting.review.stale"
    : "publicCounting.review.failed";
}

const OUTCOME_LABELS = {
  accepted: "publicCounting.review.accept",
  rejected: "publicCounting.review.reject",
} as const;

function RejectReason({ form }: { form: DecisionModel }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <Select
      id={id}
      label={t("publicCounting.review.reason")}
      value={form.reason}
      options={REJECTIONS.map((value) => ({ value, label: t(PUBLIC_REASON_LABELS[value]) }))}
      onChange={(event) => {
        form.setReason(event.target.value as Reason);
      }}
    />
  );
}

function DecisionFields({ form }: { form: DecisionModel }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <ExportChoice
        legend={t("publicCounting.review.outcome")}
        value={form.outcome}
        options={OUTCOMES.map((value) => ({ value, label: t(OUTCOME_LABELS[value]) }))}
        onChange={form.setOutcome}
      />
      {form.outcome === "rejected" && <RejectReason form={form} />}
      <TextField
        id={id}
        label={t("publicCounting.review.note")}
        value={form.note}
        maxLength={500}
        required={form.code === "other"}
        onChange={(event) => {
          form.setNote(event.target.value);
        }}
      />
    </>
  );
}

/** Accept or reject one pending contribution; the revision guards against a concurrent review. */
export function PublicDecisionForm(props: { scope: LabScope; row: PublicSubmissionDetail }) {
  const { t } = useTranslation();
  const form = useDecision(props.scope, props.row);
  return (
    <PublicWriteForm
      submitLabel={t("publicCounting.review.save")}
      isPending={form.save.isPending}
      error={form.save.error}
      failureOf={failureKey}
      variant="primary"
      onSubmit={form.submit}
    >
      <DecisionFields form={form} />
    </PublicWriteForm>
  );
}
