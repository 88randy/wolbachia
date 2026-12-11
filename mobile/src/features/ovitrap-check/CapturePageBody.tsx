import { useT } from "../../i18n/I18nProvider.tsx";
import { BagPage } from "./BagPage.tsx";
import { ConditionsPage } from "./ConditionsPage.tsx";
import { ConfirmPage } from "./ConfirmPage.tsx";
import { FindingPage } from "./FindingPage.tsx";
import { LabelPage } from "./LabelPage.tsx";
import { PhotoPage } from "./PhotoPage.tsx";
import { PointPage } from "./PointPage.tsx";
import { PreparePage } from "./PreparePage.tsx";
import { YesNoPage } from "./YesNoPage.tsx";
import type { CapturePage } from "./capture-pages.ts";
import { choose } from "./choices.ts";
import type { CaptureProps } from "./model.ts";

function PaddleQuestion(props: CaptureProps) {
  const t = useT();
  return (
    <YesNoPage
      title={t("field.capture.paddleQuestion")}
      hint={t("field.capture.paddleHint")}
      value={props.draft.paddlePresent}
      disabled={props.model.isBusy}
      onChoose={(paddlePresent) => {
        choose(props, { paddlePresent });
      }}
    />
  );
}

function EggsQuestion(props: CaptureProps) {
  const t = useT();
  return (
    <YesNoPage
      title={t("field.capture.eggsQuestion")}
      hint={t("field.capture.eggsHint")}
      value={props.draft.hasEggs}
      disabled={props.model.isBusy}
      onChoose={(hasEggs) => {
        choose(props, { hasEggs });
      }}
    />
  );
}

/** The body of the page that is showing. */
export function CapturePageBody({ page, ...props }: CaptureProps & { readonly page: CapturePage }) {
  if (page === "point") return <PointPage {...props} />;
  if (page === "label") return <LabelPage {...props} />;
  if (page === "finding") return <FindingPage {...props} />;
  if (page === "paddle") return <PaddleQuestion {...props} />;
  if (page === "eggs") return <EggsQuestion {...props} />;
  if (page === "photo") return <PhotoPage {...props} />;
  if (page === "bag") return <BagPage {...props} />;
  if (page === "prepare") return <PreparePage {...props} />;
  if (page === "conditions") return <ConditionsPage {...props} />;
  return <ConfirmPage {...props} />;
}
