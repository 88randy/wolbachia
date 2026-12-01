import type { ReactNode } from "react";
import { useT } from "../../i18n/I18nProvider.tsx";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import type { ChangeStep } from "./domain.ts";
import type { ChangeModel } from "./use-motorcycle-change.ts";

interface Props {
  readonly model: ChangeModel;
  readonly step: ChangeStep;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}

/** One step of the change: "Paso X de N", back goes one step back, the footer holds the one action. */
export function ChangeFrame({ model, step, footer, children }: Props) {
  const t = useT();
  const index = model.steps.indexOf(step);
  return (
    <ScreenScaffold
      header={
        <AppHeader
          title={t("motoChange.screen.title")}
          step={{ current: index + 1, total: model.steps.length }}
          onBack={index > 0 ? model.back : undefined}
        />
      }
      footer={footer}
    >
      {model.errorKey ? <InfoNotice tone="danger" message={t(model.errorKey)} /> : null}
      {children}
    </ScreenScaffold>
  );
}
