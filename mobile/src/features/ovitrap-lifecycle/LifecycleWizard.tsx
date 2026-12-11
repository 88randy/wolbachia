import { ArrowRight, Save } from "lucide-react-native";
import { DiagnosticLine } from "../diagnostics/DiagnosticLine.tsx";
import { useState } from "react";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { PrimaryButton } from "../../ui/PrimaryButton.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { LifecycleConfirmPage } from "./LifecycleConfirmPage.tsx";
import { LifecycleLabelPage } from "./LifecycleLabelPage.tsx";
import { LifecyclePhotoPage } from "./LifecyclePhotoPage.tsx";
import { LifecycleReasonPage } from "./LifecycleReasonPage.tsx";
import { LifecycleRecoveryPage } from "./LifecycleRecoveryPage.tsx";
import { RemoveSheet } from "./RemoveSheet.tsx";
import { needsOther } from "./domain.ts";
import type { LifecycleProps } from "./model.ts";
import type { LifecycleDraft, LifecycleKind } from "./types.ts";
import { useLifecycleSave } from "./use-lifecycle-save.ts";

type Page = "recovery" | "reason" | "label" | "photo" | "confirm";

const PAGES: Readonly<Record<LifecycleKind, readonly Page[]>> = {
  replace: ["reason", "label", "photo", "confirm"],
  relocate: ["reason", "photo", "confirm"],
  remove: ["recovery", "reason", "photo", "confirm"],
};

function isPageDone(page: Page, draft: LifecycleDraft): boolean {
  if (page === "recovery") return draft.recovery !== null;
  if (page === "reason")
    return draft.reasonCode !== "" && (!needsOther(draft) || draft.otherText.trim() !== "");
  if (page === "label") return draft.labelScanned === true;
  if (page === "photo") return draft.evidence.length > 0;
  return true;
}

function resumeIndex(pages: readonly Page[], draft: LifecycleDraft): number {
  const open = pages.findIndex((page) => !isPageDone(page, draft));
  if (open === -1) return pages.length - 1;
  // Show the label just scanned before moving on, as the design asks ("Escanear otra · Continuar").
  return pages[open - 1] === "label" ? open - 1 : open;
}

function PageBody({ page, ...props }: LifecycleProps & { readonly page: Page }) {
  if (page === "recovery") return <LifecycleRecoveryPage {...props} />;
  if (page === "reason") return <LifecycleReasonPage {...props} />;
  if (page === "label") return <LifecycleLabelPage {...props} />;
  if (page === "photo") return <LifecyclePhotoPage {...props} />;
  return <LifecycleConfirmPage {...props} />;
}

interface FooterProps extends Pick<LifecycleProps, "model" | "draft"> {
  readonly save: ReturnType<typeof useLifecycleSave>;
  readonly index: number;
  readonly setIndex: (index: number) => void;
}

function WizardFooter({ model, draft, save, index, setIndex }: FooterProps) {
  const t = useT();
  if (index === PAGES[draft.kind].length - 1)
    return (
      <PrimaryButton
        tone={draft.kind === "remove" ? "danger" : "default"}
        icon={Save}
        label={t(`field.lifecycle.save.${draft.kind}`)}
        isLoading={model.isBusy}
        disabled={model.isBusy || save.isBlocked}
        onPress={save.submit}
      />
    );
  const page = PAGES[draft.kind][index] ?? "confirm";
  return (
    <PrimaryButton
      icon={ArrowRight}
      label={t("field.action.next")}
      disabled={model.isBusy || !isPageDone(page, draft)}
      onPress={() => {
        setIndex(index + 1);
      }}
    />
  );
}

function WizardHeader({
  draft,
  index,
  onBack,
}: Pick<LifecycleProps, "draft"> & {
  readonly index: number;
  readonly onBack: (index: number) => void;
}) {
  const t = useT();
  return (
    <AppHeader
      title={t(`field.lifecycle.kind.${draft.kind}`)}
      subtitle={t("field.lifecycle.confirmPoint", { code: draft.point.code })}
      step={{ current: index + 1, total: PAGES[draft.kind].length }}
      onBack={
        index === 0
          ? undefined
          : () => {
              onBack(index - 1);
            }
      }
    />
  );
}

/** Replace, move or retire a trap, one question per page, "Paso X de N", one button at the bottom. */
export function LifecycleWizard(props: LifecycleProps) {
  const { model, draft } = props;
  const t = useT();
  const pages = PAGES[draft.kind];
  // The label scanner is its own screen: coming back resumes at the first unfinished page.
  const [index, setIndex] = useState(() => resumeIndex(pages, draft));
  const save = useLifecycleSave(props);
  return (
    <ScreenScaffold
      header={<WizardHeader draft={draft} index={index} onBack={setIndex} />}
      footer={
        <WizardFooter model={model} draft={draft} save={save} index={index} setIndex={setIndex} />
      }
    >
      {model.errorKey ? <InfoNotice tone="danger" message={t("field.lifecycle.problem")} /> : null}
      <DiagnosticLine errorKey={model.errorKey} />
      <PageBody page={pages[index] ?? "confirm"} {...props} />
      <RemoveSheet
        isOpen={save.isOpen}
        close={save.close}
        save={save.save}
        isBusy={model.isBusy}
        draft={draft}
      />
    </ScreenScaffold>
  );
}
