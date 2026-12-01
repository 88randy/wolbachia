import { useTranslation } from "react-i18next";
import { PageFrame } from "../../components/templates/PageFrame";
import { PageHeader } from "../../components/templates/PageHeader";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useDocumentTitle } from "../../shell/use-document-title";
import { useW54Page } from "./use-w54-page";
import { W54FilterBar } from "./W54FilterBar";
import { W54Results } from "./W54Results";

/** W54: authoritative prevalence figures and their independently permission-scoped cohorts. */
export function W54Page() {
  const { t } = useTranslation();
  const page = useW54Page();
  const format = useFormatDateTime();
  const title = t("analytics.dashboards.prevalence.title");
  useDocumentTitle(title);
  const cutoff = page.query.data?.cutoff;
  return (
    <PageFrame>
      <PageHeader
        title={title}
        description={t("analytics.w54.description")}
        actions={
          cutoff ? (
            <span className="text-xs text-ink-2">
              {t("analytics.cutoff", { date: format(cutoff) })}
            </span>
          ) : undefined
        }
      />
      <W54FilterBar filters={page.filters} change={page.change} />
      <W54Results {...page} />
    </PageFrame>
  );
}
