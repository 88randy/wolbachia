import { useTranslation } from "react-i18next";
import { AreaHomeView } from "../area-home/AreaHomeView";
import { useMe } from "../session/use-me";
import { displayNameOf } from "../shell/user-display";
import { InlineNotice } from "../ui/InlineNotice";
import { useHomeModel } from "./use-home-model";
import { useHomeShortcuts } from "./use-home-shortcuts";

/**
 * W2 Home (issue 450) on the area-home template: a greeting, today's figures from the summary,
 * the critical and overdue records to open, and the areas the user can open.
 */
export function HomePage() {
  const { t } = useTranslation();
  const { user } = useMe();
  const model = useHomeModel();
  const shortcuts = useHomeShortcuts();
  return (
    <AreaHomeView
      id="home"
      title={t("hub.home.greeting", { name: displayNameOf(user) })}
      description={t("hub.home.subtitle")}
      stripLabel={t("discovery.home.summary")}
      stages={model.stages}
      notice={
        model.support && (
          <InlineNotice tone="info">
            <p>{t("discovery.home.support", { contact: model.support })}</p>
          </InlineNotice>
        )
      }
      inbox={model.inbox(t("discovery.home.attention"))}
      shortcuts={shortcuts}
      shortcutsTitle={t("hub.home.shortcuts")}
    />
  );
}
