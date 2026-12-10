import { useTranslation } from "react-i18next";
import { Timeline } from "../../components/kit/Timeline";
import type { TimelineEntry } from "../../components/kit/Timeline";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { knownParts } from "./visibility-parts";
import type { Visibility } from "./visibility-parts";

/** The published versions, newest first, each with its level, parts, author and date. */
export function VisibilityHistory({ history }: { history: Visibility["history"] }) {
  const { t } = useTranslation();
  const formatDateTime = useFormatDateTime();
  const entries: TimelineEntry[] = history.map((version) => {
    const parts = knownParts(version.parts).map((part) => t(`trainings.visibility.part.${part}`));
    const author = version.author_name ?? t("trainings.visibility.history.unknownAuthor");
    const label = t("trainings.visibility.history.version", { revision: version.revision });
    return {
      id: version.id,
      title: `${label} ·${t(`trainings.visibility.level.${version.level}`)}`,
      dateTime: version.created_at,
      when: formatDateTime(version.created_at),
      detail: [author, parts.join(", ")].filter(Boolean).join("\n"),
    };
  });
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h3 className="m-0 text-label font-semibold text-ink">
        {t("trainings.visibility.history.title")}
      </h3>
      {entries.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("trainings.visibility.history.empty")}</p>
      ) : (
        <Timeline label={t("trainings.visibility.history.title")} entries={entries} />
      )}
    </section>
  );
}
