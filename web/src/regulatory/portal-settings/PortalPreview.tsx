import { EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { SUMMARY_CODES } from "../../portal/portal-data";
import type { PortalHomeData, SummaryCode } from "../../portal/portal-data";
import { usePortalPeriodText } from "../../portal/use-portal-period-text";
import { useMe } from "../../session/use-me";
import { CardSkeleton } from "../../ui/CardSkeleton";
import { InlineNotice } from "../../ui/InlineNotice";
import { usePortalPreview } from "./use-portal-preview";

function useFigureColumns(home: PortalHomeData): CardTableColumn<SummaryCode>[] {
  const { t } = useTranslation();
  const formatNumber = useFormatNumber();
  const valueOf = (code: SummaryCode) => {
    const value = home.values[code];
    if (home.suppressed[code])
      return (
        <span className="inline-flex items-center gap-1.5">
          <EyeOff aria-hidden="true" className="size-4" />
          {t("portal.state.suppressed")}
        </span>
      );
    if (value === null || value === undefined) return t("portal.card.noData");
    return code === "egg_positivity" ? `${formatNumber(value)} %` : formatNumber(value);
  };
  return [
    {
      id: "indicator",
      header: t("regulatory.portal.preview.col.indicator"),
      cell: (code) => t(`regulatory.portal.indicator.${code}`),
    },
    {
      id: "value",
      header: t("regulatory.portal.preview.col.value"),
      align: "end",
      cell: valueOf,
    },
  ];
}

function PreviewFigures({ home }: { home: PortalHomeData }) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const periodText = usePortalPeriodText();
  const columns = useFigureColumns(home);
  const codes = SUMMARY_CODES.filter((code) => home.enabled.includes(code));
  const cutoffText =
    home.cutoff === null
      ? t("portal.noCutoff")
      : t("portal.cutoff", { date: formatDateTime(home.cutoff) });
  return (
    <div className="flex flex-col gap-3">
      <CardTable
        label={t("regulatory.portal.preview.title")}
        columns={columns}
        rows={codes}
        rowKey={(code) => code}
      />
      <p className="m-0 px-5 text-label text-ink-2">
        {cutoffText} · {t("portal.period.label", { period: periodText(home.period) })}
      </p>
      <p className="m-0 px-5 text-label text-ink-2">
        {t("regulatory.portal.preview.policy", { policy: home.policy })}
      </p>
    </div>
  );
}

/** What the public sees with the SAVED configuration, so the admin can check before turning on. */
export function PortalPreview({ revision }: { revision: number }) {
  const { t } = useTranslation();
  const slug = useMe().organization?.slug ?? "";
  const query = usePortalPreview(slug);
  return (
    <Section
      title={t("regulatory.portal.preview.title")}
      description={t("regulatory.portal.preview.description")}
      inset="flush"
    >
      <div className="pb-4">
        {revision === 0 ? (
          <p className="m-0 px-5 pt-4 text-label text-ink-2">
            {t("regulatory.portal.preview.pending")}
          </p>
        ) : query.data ? (
          <PreviewFigures home={query.data} />
        ) : query.isError ? (
          <div className="px-5 pt-4">
            <InlineNotice tone="critical">{t("regulatory.portal.preview.error")}</InlineNotice>
          </div>
        ) : (
          <CardSkeleton />
        )}
      </div>
    </Section>
  );
}
