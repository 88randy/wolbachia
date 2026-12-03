import { CircleCheck } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import type { OutboxEvent } from "../../outbox/outbox-event.ts";
import { AppHeader } from "../../ui/AppHeader.tsx";
import { EmptyState } from "../../ui/EmptyState.tsx";
import { InfoNotice } from "../../ui/InfoNotice.tsx";
import { ScreenScaffold } from "../../ui/ScreenScaffold.tsx";
import { CommunityDoneActions } from "./CommunityDoneActions.tsx";
import { communityStatus } from "./community-status.ts";

interface Props {
  readonly event: OutboxEvent | null;
  readonly onAnother: () => void;
}

/** The activity is on the phone; the server's answer, when it comes, shows below. */
export function CommunityDone({ event, onAnother }: Props) {
  const t = useT();
  const status = communityStatus(event);
  return (
    <ScreenScaffold
      header={<AppHeader title={t("courier.flow.community.title")} onBack={null} />}
      footer={<CommunityDoneActions onAnother={onAnother} />}
    >
      <EmptyState
        icon={CircleCheck}
        title={t("courier.flow.community.doneTitle")}
        message={t("courier.flow.community.doneBody")}
      />
      <InfoNotice tone={status.tone} message={t(status.key)} />
    </ScreenScaffold>
  );
}
