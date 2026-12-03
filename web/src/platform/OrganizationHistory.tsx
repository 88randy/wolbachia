import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { Timeline } from "../components/kit/Timeline";
import { useFormatDate } from "../format/use-formatters";
import type { PlatformOrganizationDetail } from "./platform-queries";

/** What happened to the organization (rail): action, who and when, and the reason if any. */
export function OrganizationHistory({
  organization,
}: {
  organization: PlatformOrganizationDetail;
}) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const title = t("platform.detail.history");
  const entries = organization.history.map((entry, index) => ({
    id: `${entry.created_at}-${String(index)}`,
    title: t(`platform.history.${entry.action}`, { defaultValue: entry.action }),
    dateTime: entry.created_at,
    when: formatDate(entry.created_at),
    detail: [entry.actor_name, entry.reason && `“${entry.reason}”`].filter(Boolean).join(" · "),
  }));
  return (
    <Section title={title}>
      {entries.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("platform.detail.noHistory")}</p>
      ) : (
        <Timeline label={title} entries={entries} />
      )}
    </Section>
  );
}
