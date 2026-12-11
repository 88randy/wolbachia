import { ArrowRight, CircleCheck, CircleX } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { ChoiceButton } from "../../ui/ChoiceButton.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ChoiceRow } from "../field-ui/ChoiceRow.tsx";
import { StepQuestion } from "../field-ui/StepQuestion.tsx";
import { ShiftField } from "../shift-open/ShiftField.tsx";
import { quantityValue } from "./domain.ts";
import { isReceiptReadOnly } from "./editing.ts";
import { ReceiptDamagePhoto } from "./ReceiptDamagePhoto.tsx";
import { ReceiptFrame } from "./ReceiptFrame.tsx";
import type { ReceiptDraft } from "./receipt-types.ts";
import type { M05Model } from "./use-m-05.ts";

type Kind = "missing" | "damaged" | "other";
const KINDS: readonly Kind[] = ["missing", "damaged", "other"];

function useDiscrepancyEdit(model: M05Model) {
  return (kind: Kind, text: string) => {
    model.edit(
      "discrepancy",
      (eventId) => model.service.discrepancy(kind, text, eventId),
      (draft) => ({ ...draft, signature: null, discrepancy: { kind, text } }),
    );
  };
}

interface Props {
  readonly model: M05Model;
  readonly draft: ReceiptDraft;
  readonly onNext: () => void;
  readonly onBack: () => void;
}

function DiscrepancyDetail({
  model,
  draft,
  isLocked,
}: {
  readonly model: M05Model;
  readonly draft: ReceiptDraft;
  readonly isLocked: boolean;
}) {
  const t = useT();
  const edit = useDiscrepancyEdit(model);
  const discrepancy = draft.discrepancy;
  return (
    <>
      {discrepancy === null ? null : (
        <ShiftField
          label={t("field.receipt.whatHappened")}
          value={discrepancy.text}
          disabled={isLocked}
          onChange={(text) => {
            edit(discrepancy.kind, text);
          }}
        />
      )}
      {discrepancy?.kind === "damaged" ? <ReceiptDamagePhoto model={model} draft={draft} /> : null}
    </>
  );
}

function KindChoices({
  model,
  draft,
  isLocked,
}: {
  readonly model: M05Model;
  readonly draft: ReceiptDraft;
  readonly isLocked: boolean;
}) {
  const t = useT();
  const edit = useDiscrepancyEdit(model);
  return (
    <View className="gap-3">
      {KINDS.map((kind) => (
        <ChoiceRow
          key={kind}
          label={t(`field.receipt.kind.${kind}`)}
          isSelected={draft.discrepancy?.kind === kind}
          disabled={isLocked}
          onPress={() => {
            edit(kind, draft.discrepancy?.text ?? "");
          }}
        />
      ))}
    </View>
  );
}

function ProblemKinds({
  model,
  draft,
  isLocked,
}: {
  readonly model: M05Model;
  readonly draft: ReceiptDraft;
  readonly isLocked: boolean;
}) {
  const t = useT();
  return (
    <>
      <StepQuestion title={t("field.receipt.whatKind")} />
      <KindChoices model={model} draft={draft} isLocked={isLocked} />
      <DiscrepancyDetail model={model} draft={draft} isLocked={isLocked} />
    </>
  );
}

interface AnswerProps {
  readonly hasProblem: boolean;
  readonly isDisabledYes: boolean;
  readonly isLocked: boolean;
  readonly onAnswer: (wantsProblem: boolean) => void;
}

function AnswerButtons({ hasProblem, isDisabledYes, isLocked, onAnswer }: AnswerProps) {
  const t = useT();
  return (
    <View className="flex-row gap-3">
      <ChoiceButton
        tone="yes"
        icon={CircleCheck}
        label={t("courier.choice.yes")}
        isSelected={!hasProblem}
        disabled={isDisabledYes || isLocked}
        onPress={() => {
          onAnswer(false);
        }}
      />
      <ChoiceButton
        tone="no"
        icon={CircleX}
        label={t("courier.choice.no")}
        isSelected={hasProblem}
        disabled={isLocked}
        onPress={() => {
          onAnswer(true);
        }}
      />
    </View>
  );
}

function hasCountMismatch(draft: ReceiptDraft): boolean {
  return draft.lines.some((line) => quantityValue(line.quantity) !== quantityValue(line.expected));
}

function NextButton({
  isComplete,
  onNext,
}: {
  readonly isComplete: boolean;
  readonly onNext: () => void;
}) {
  const t = useT();
  return (
    <PrimaryButton
      icon={ArrowRight}
      label={t("field.action.next")}
      disabled={!isComplete}
      onPress={onNext}
    />
  );
}

/** Step 2 of 3: did everything arrive fine? A count that differs forces the "No" answer. */
export function ReceiptProblemStep({ model, draft, onNext, onBack }: Props) {
  const t = useT();
  const hasMismatch = hasCountMismatch(draft);
  const [wantsProblem, setWantsProblem] = useState(false);
  const hasProblem = wantsProblem || hasMismatch || draft.discrepancy !== null;
  const discrepancy = draft.discrepancy;
  const isLocked = isReceiptReadOnly(model);
  const isComplete = !hasProblem || (discrepancy !== null && isDiscrepancyDone(discrepancy, draft));
  return (
    <ReceiptFrame
      model={model}
      step={2}
      onBack={onBack}
      footer={<NextButton isComplete={isComplete} onNext={onNext} />}
    >
      <StepQuestion title={t("field.receipt.okQuestion")} />
      <AnswerButtons
        hasProblem={hasProblem}
        isDisabledYes={hasMismatch || discrepancy !== null}
        isLocked={isLocked}
        onAnswer={setWantsProblem}
      />
      {hasMismatch ? <InfoNotice tone="info" message={t("field.receipt.mismatchHint")} /> : null}
      {hasProblem ? <ProblemKinds model={model} draft={draft} isLocked={isLocked} /> : null}
    </ReceiptFrame>
  );
}

function isDiscrepancyDone(
  discrepancy: NonNullable<ReceiptDraft["discrepancy"]>,
  draft: ReceiptDraft,
): boolean {
  if (discrepancy.kind === "other") return discrepancy.text.trim().length > 0;
  return discrepancy.kind !== "damaged" || draft.evidence.length > 0;
}
