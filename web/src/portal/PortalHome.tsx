import { useParams } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AreaIndex } from "../components/kit/AreaIndex";
import type { AreaShortcut } from "../components/kit/ShortcutList";
import { PortalCutoff } from "./PortalCutoff";
import { PortalPeriodNote } from "./PortalPeriodNote";
import { usePortalHome, SUMMARY_CODES } from "./portal-data";
import type { PortalHomeData, SummaryCode } from "./portal-data";
import { usePortalFormat } from "./use-portal-format";

/** The public page that details each indicator, when the organization publishes it. */
function detailOf(code: SummaryCode, home: PortalHomeData, orgSlug: string): AreaShortcut["link"] {
  const params = { orgSlug };
  if (code === "quadrants_covered")
    return home.enabled.includes("coverage") ? { to: "/portal/$orgSlug/map", params } : undefined;
  return home.enabled.includes("releases_by_week")
    ? { to: "/portal/$orgSlug/trends", params }
    : undefined;
}

/**
 * W69 (issue 450): the index variant inside the portal layout. One row per published indicator
 * with its value as status. Aggregates only; small-cell suppression stays the API's.
 */
export function PortalHome() {
  const { t } = useTranslation();
  const { orgSlug } = useParams({ strict: false });
  const slug = orgSlug ?? "";
  const home = usePortalHome(slug).data;
  const format = usePortalFormat();
  if (!home) return null;
  const valueOf = (code: SummaryCode) => {
    const value = home.values[code];
    if (home.suppressed[code]) return t("portal.state.suppressed");
    if (value === null || value === undefined) return t("portal.card.noData");
    return code === "egg_positivity" ? `${format.number(value)} %` : format.number(value);
  };
  const sections = SUMMARY_CODES.filter((code) => home.enabled.includes(code)).map(
    (code): AreaShortcut => ({
      id: code,
      label: t(`portal.card.${code}`),
      description: t(`portal.card.${code}.hint`),
      status: valueOf(code),
      link: detailOf(code, home, slug),
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <PortalCutoff iso={home.cutoff} />
        <PortalPeriodNote period={home.period} />
      </div>
      <AreaIndex
        title={t("portal.home.title", { organization: home.organization.name })}
        description={t("portal.home.lead")}
        sectionsTitle={t("hub.portalHome.sections")}
        sections={sections}
      />
    </div>
  );
}
