import { UnfinishedDraftsSheet } from "../../features/unfinished-drafts/UnfinishedDraftsSheet.tsx";
import { useNavigation } from "../../navigation/NavigationProvider.tsx";
import { AccessSection } from "./AccessSection.tsx";
import { SignOutControl } from "./SignOutControl.tsx";
import { SettingsStateView } from "./SettingsStateView.tsx";
import { useDraftsSheet } from "./use-drafts-sheet.ts";
import { useSettingsState } from "./use-settings-state.ts";

/** What is still on the phone, the unfinished drafts list, and the lock / sign-out actions. */
export function SafetySection() {
  const state = useSettingsState();
  const { push } = useNavigation();
  const drafts = useDraftsSheet(state.retry);
  return (
    <>
      <SettingsStateView
        state={state.state}
        hasError={state.hasError}
        onInbox={() => {
          push({ name: "inbox" });
        }}
        onDrafts={drafts.open}
        onRetry={state.retry}
      />
      <AccessSection onLock={state.lock}>
        <SignOutControl onDrafts={drafts.open} draftsRevision={drafts.revision} />
      </AccessSection>
      <UnfinishedDraftsSheet
        isOpen={drafts.isOpen}
        onClose={drafts.close}
        onChanged={drafts.changed}
      />
    </>
  );
}
