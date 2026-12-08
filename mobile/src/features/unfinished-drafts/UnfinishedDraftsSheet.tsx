import { Modal, View } from "react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import type { Route } from "../../navigation/routes.ts";
import { useStyles } from "../../theme/ThemeProvider.tsx";
import { AppScrollView } from "../../ui/AppScrollView.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { createSheetStyles } from "../ovitrap-lifecycle/sheet-styles.ts";
import { DraftRow } from "./DraftRow.tsx";
import type { UnfinishedDraft } from "./types.ts";
import { draftKey, useUnfinishedDrafts } from "./use-unfinished-drafts.ts";

interface Props {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** A draft was discarded: whoever counted pending work counts it again. */
  readonly onChanged: () => void;
}

type Model = ReturnType<typeof useUnfinishedDrafts>;

function DraftListItem({
  model,
  draft,
  onContinue,
}: {
  readonly model: Model;
  readonly draft: UnfinishedDraft;
  readonly onContinue: (route: Route) => void;
}) {
  return (
    <DraftRow
      draft={draft}
      startedText={model.startedText(draft)}
      isConfirming={model.confirming === draftKey(draft)}
      isBusy={model.isBusy}
      onContinue={() => {
        onContinue(draft.resume);
      }}
      onAskDiscard={() => {
        model.ask(draft);
      }}
      onCancelDiscard={model.cancel}
      onConfirmDiscard={() => {
        model.discard(draft);
      }}
    />
  );
}

function DraftList({
  model,
  onContinue,
}: {
  readonly model: Model;
  readonly onContinue: (route: Route) => void;
}) {
  const t = useT();
  const styles = useStyles(createSheetStyles);
  return (
    <AppScrollView contentContainerStyle={styles.content}>
      {model.drafts.length === 0 ? <AppText>{t("mobile.drafts.empty")}</AppText> : null}
      {model.drafts.map((draft) => (
        <DraftListItem key={draftKey(draft)} model={model} draft={draft} onContinue={onContinue} />
      ))}
    </AppScrollView>
  );
}

/** "Borradores sin terminar": each one can be continued (its own screen) or discarded after a confirmation. */
export function UnfinishedDraftsSheet({ isOpen, onClose, onChanged }: Props) {
  const t = useT();
  const { push } = useNavigation();
  const styles = useStyles(createSheetStyles);
  const model = useUnfinishedDrafts({ isOpen, onChanged, onEmpty: onClose });
  return (
    <Modal transparent visible={isOpen} onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.scrim} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <AppText variant="h1" accessibilityRole="header">
            {t("mobile.drafts.title")}
          </AppText>
          <AppText>{t("mobile.drafts.body")}</AppText>
          {model.hasError ? (
            <InfoNotice tone="warning" message={t("mobile.drafts.discardFailed")} />
          ) : null}
          <DraftList
            model={model}
            onContinue={(route) => {
              onClose();
              push(route);
            }}
          />
          <SecondaryButton label={t("common.actions.close")} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
