import { Bell } from "lucide-react-native";
import { useT } from "../../i18n/I18nProvider.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { InboxSection } from "../../screens/inbox/InboxSection.tsx";
import { AppText } from "../../ui/AppText.tsx";
import { Card } from "../../ui/Card.tsx";
import { SecondaryButton } from "../../ui/SecondaryButton.tsx";
import { noticeView } from "./notice-codes.ts";
import type { Notice } from "./notice-contract.ts";
import { useNotices } from "./use-notices.ts";

function NoticeCard({ notice }: { readonly notice: Notice }) {
  const t = useT();
  const { push } = useNavigation();
  const view = noticeView(notice.code, notice.params);
  const open = () => {
    if (view.target.kind === "shiftReply") {
      push({
        name: "shiftReply",
        shiftId: view.target.shiftId,
        decisionId: view.target.decisionId,
      });
    } else {
      push({ name: "noticeDetail", noticeId: notice.id });
    }
  };
  return (
    <Card>
      <AppText variant="body">{t(view.messageKey)}</AppText>
      <AppText variant="caption" tone="secondary" isMonospace>
        {notice.createdAt}
      </AppText>
      <SecondaryButton icon={Bell} label={t(view.actionKey)} onPress={open} />
    </Card>
  );
}

/** P28: the notices the office sent (shift observed, decisions, suspensions). Nothing is deleted. */
export function NoticeSection() {
  const t = useT();
  const notices = useNotices();
  if (notices.length === 0) return null;
  return (
    <InboxSection title={t("mobile.notices.title")}>
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
    </InboxSection>
  );
}
