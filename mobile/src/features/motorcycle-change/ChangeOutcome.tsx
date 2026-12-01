import type { MessageKey } from "@wolbachia/i18n";
import { useT } from "../../i18n/I18nProvider.tsx";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { outcomeView } from "./change-status.ts";
import type { OutcomeKind } from "./change-status.ts";

interface Props {
  readonly event: OutboxEvent;
  readonly kind: OutcomeKind;
  readonly title: MessageKey;
  /** The motorcycle in use now: after a rejected change it is the one the courier stays on. */
  readonly current: string;
}

/** Phone-saved, received, in review and rejected stay different words (never one "success"). */
export function ChangeOutcome({ event, kind, title, current }: Props) {
  const t = useT();
  const view = outcomeView(event, kind);
  return (
    <>
      <InfoNotice
        tone={view.tone}
        title={t(title)}
        message={t(view.messageKey, { code: current })}
      />
      {view.detailKey === null ? null : <InfoNotice tone={view.tone} message={t(view.detailKey)} />}
    </>
  );
}
