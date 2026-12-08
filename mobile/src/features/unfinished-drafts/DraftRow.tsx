import { ArrowRight, Trash2 } from "lucide-react-native";
import { View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import type { KeepReason, UnfinishedDraft } from "./types.ts";
import { KIND_LABEL } from "./kind-label.ts";

const KEEP_TEXT = {
  shift: "mobile.drafts.keepShift",
  chain: "mobile.drafts.keepChain",
} as const satisfies Record<KeepReason, string>;

interface Props {
  readonly draft: UnfinishedDraft;
  readonly startedText: string | null;
  readonly isConfirming: boolean;
  readonly isBusy: boolean;
  readonly onContinue: () => void;
  readonly onAskDiscard: () => void;
  readonly onCancelDiscard: () => void;
  readonly onConfirmDiscard: () => void;
}

function DraftSummary({ draft, startedText }: Pick<Props, "draft" | "startedText">) {
  const t = useT();
  return (
    <>
      <AppText variant="bodyStrong">{t(KIND_LABEL[draft.kind])}</AppText>
      {draft.label === null ? null : <AppText isMonospace>{draft.label}</AppText>}
      {startedText === null ? null : (
        <AppText variant="caption" tone="secondary">
          {t("mobile.drafts.startedAt", { at: startedText })}
        </AppText>
      )}
    </>
  );
}

/** The discard confirmation says what is lost: the draft never became a record and is not sent. */
function DiscardConfirm(
  props: Pick<Props, "draft" | "isBusy" | "onConfirmDiscard" | "onCancelDiscard">,
) {
  const t = useT();
  return (
    <>
      <InfoNotice
        tone="warning"
        title={t("mobile.drafts.discardTitle")}
        message={
          props.draft.hasLabelWarning
            ? `${t("mobile.drafts.discardBody")} ${t("mobile.drafts.discardLabelWarning")}`
            : t("mobile.drafts.discardBody")
        }
      />
      <PrimaryButton
        tone="danger"
        icon={Trash2}
        label={t("mobile.drafts.discardConfirm")}
        isLoading={props.isBusy}
        onPress={props.onConfirmDiscard}
      />
      <SecondaryButton
        label={t("common.actions.cancel")}
        disabled={props.isBusy}
        onPress={props.onCancelDiscard}
      />
    </>
  );
}

/** Continue always; discard unless the draft must be kept (then the reason is written out). */
function DraftActions(props: Pick<Props, "draft" | "onContinue" | "onAskDiscard">) {
  const t = useT();
  const { keepReason } = props.draft;
  return (
    <>
      <SecondaryButton
        icon={ArrowRight}
        label={t("mobile.drafts.continue")}
        onPress={props.onContinue}
      />
      {keepReason === null ? (
        <SecondaryButton
          tone="danger"
          icon={Trash2}
          label={t("mobile.drafts.discard")}
          onPress={props.onAskDiscard}
        />
      ) : (
        <AppText variant="caption" tone="secondary">
          {t(KEEP_TEXT[keepReason])}
        </AppText>
      )}
    </>
  );
}

/** One draft: what it is, when it started, its code; continue it or (when allowed) discard it after a confirmation. */
export function DraftRow(props: Props) {
  return (
    <View className="gap-2 rounded-2xl border border-line bg-surface p-4">
      <DraftSummary draft={props.draft} startedText={props.startedText} />
      {props.isConfirming ? <DiscardConfirm {...props} /> : <DraftActions {...props} />}
    </View>
  );
}
