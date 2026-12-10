import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { CardTable } from "../components/kit/CardTable";
import { Section } from "../components/kit/Section";
import { PortalApiAccess } from "./PortalApiAccess";
import { useDownloadsColumns } from "./use-downloads-columns";

type Downloads = Schemas["PortalDownloads"];

function ReportsTable({ slug, rows }: { slug: string; rows: Downloads["reports"] }) {
  const { t } = useTranslation();
  const columns = useDownloadsColumns(slug);
  return (
    <Section title={t("portal.downloads.tableTitle")} inset="flush">
      {rows.length === 0 ? (
        <p className="m-0 px-5 pb-5 text-label text-ink-2">{t("portal.downloads.empty")}</p>
      ) : (
        <CardTable
          label={t("portal.downloads.tableTitle")}
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.report}:${row.audience}`}
        />
      )}
    </Section>
  );
}

interface PortalDownloadsContentProps {
  slug: string;
  data: Downloads;
  /** Indicators the organization publishes: the ones the institution API can answer. */
  enabled: readonly string[];
}

/** W71 once loaded: the title, the reports, the policy and (signed in only) the API access. */
export function PortalDownloadsContent({ slug, data, enabled }: PortalDownloadsContentProps) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h1 className="m-0 text-3xl leading-tight font-bold tracking-tight text-ink">
          {t("portal.downloads.title")}
        </h1>
        <p className="m-0 max-w-2xl text-lg leading-7 text-ink-2">{t("portal.downloads.lead")}</p>
      </section>
      <ReportsTable slug={slug} rows={data.reports} />
      <p className="m-0 text-label text-ink-2">
        {t("portal.downloads.policy", { policy: data.suppression_policy_version })}
      </p>
      {data.signed_in && (
        <PortalApiAccess
          indicators={enabled}
          policy={data.suppression_policy_version}
          docsUrl={data.api_docs_url}
        />
      )}
    </div>
  );
}
