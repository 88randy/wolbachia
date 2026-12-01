import { useTranslation } from "react-i18next";
import { PageFrame } from "../components/templates/PageFrame";
import { PageHeader } from "../components/templates/PageHeader";
import { useFormatDateTime } from "../format/use-format-date-time";
import { useDocumentTitle } from "../shell/use-document-title";
import { useW53Page } from "./use-w53-page";
import { W53FilterBar } from "./W53FilterBar";
import { W53Results } from "./W53Results";

/** W53: laboratory counts and the backend's weekly block read model. */
export function W53Page() {
  const { t } = useTranslation();
  const page = useW53Page();
  const format = useFormatDateTime();
  const title = t("analytics.dashboards.entomology.title");
  useDocumentTitle(title);
  const cutoff = page.query.data?.cutoff;
  const actions = cutoff ? (
    <span className="text-xs text-ink-2">{t("analytics.cutoff", { date: format(cutoff) })}</span>
  ) : undefined;
  return (
    <PageFrame>
      <PageHeader title={title} description={t("analytics.w53.description")} actions={actions} />
      <W53FilterBar filters={page.filters} onChange={page.change} />
      <W53Results {...page} />
    </PageFrame>
  );
}
