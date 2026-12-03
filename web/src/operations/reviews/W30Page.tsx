import { useTranslation } from "react-i18next";
import { ListPage } from "../../components/kit/ListPage";
import { PageShell } from "../../components/kit/PageShell";
import { useMe } from "../../session/use-me";
import { useDocumentTitle } from "../../shell/use-document-title";
import { InlineNotice } from "../../ui/InlineNotice";
import { ReviewQuickView } from "./ReviewQuickView";
import { ReviewTray } from "./ReviewTray";
import { useReviewScope } from "./use-review-scope";

type Me = ReturnType<typeof useMe>;
type Dimension = Me["scope"]["centers"];
const hasDimension = (mode: Dimension) =>
  mode.mode === "all" || (mode.mode === "selected" && mode.ids.length > 0);

function hasAccess(me: Me) {
  return (
    me.permissions.includes("review_item.read") &&
    hasDimension(me.scope.centers) &&
    hasDimension(me.scope.quadrants)
  );
}

function Denied() {
  const { t } = useTranslation();
  useDocumentTitle(t("reviews.workspace.title"));
  return (
    <PageShell>
      <InlineNotice tone="warning">{t("reviews.workspace.denied")}</InlineNotice>
    </PageShell>
  );
}

/**
 * W30 on the list template: the queue, and the chosen item with its decision in the quick view.
 * Review items have no human code yet, so `?peek=` carries the item id (backend gap).
 */
export function W30Page() {
  const { t } = useTranslation();
  const scope = useReviewScope();
  const me = useMe();
  const owner = JSON.stringify([
    me.user.id,
    me.organization?.slug,
    me.permissions.includes("review_item.decide"),
  ]);
  if (!hasAccess(me)) return <Denied />;
  return (
    <ListPage
      key={owner}
      title={t("reviews.workspace.title")}
      description={t("reviews.workspace.purpose")}
      quickView={<ReviewQuickView scope={scope} />}
    >
      <ReviewTray scope={scope} />
    </ListPage>
  );
}
