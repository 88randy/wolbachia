import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { useLanguage } from "../i18n/use-language";
import { useCan } from "../session/use-can";
import { recentCountsOptions } from "./count-side-query";
import { BagCodeLink } from "./trace/BagCodeLink";
import type { Count, LabScope } from "./lab-query";

const SHOWN = 5;

function RecentList({ rows }: { rows: Count[] }) {
  const { language } = useLanguage();
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center justify-between gap-3 py-2 text-label">
          <span className="min-w-0 truncate text-ink-2">
            {row.bag_code ? <BagCodeLink code={row.bag_code} /> : "-"}
          </span>
          <span className="font-mono font-semibold text-ink tabular-nums">
            {new Intl.NumberFormat(language).format(row.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function CorrectLink() {
  const { t } = useTranslation();
  if (!useCan()("egg_count.read")) return null;
  return (
    <Link to="/lab/count-history" className="text-label font-semibold text-action hover:underline">
      {t("lab.count.correct")}
    </Link>
  );
}

/** Side card: the last five counts (bag code and number) and a way to correct one. */
export function RecentCounts({ scope }: { scope: LabScope }) {
  const { t } = useTranslation();
  const recent = useQuery(recentCountsOptions(scope));
  const rows = (recent.data?.results ?? []).filter((row) => !row.voided).slice(0, SHOWN);
  return (
    <Section title={t("lab.count.recent")} actions={<CorrectLink />}>
      {rows.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("lab.count.recentEmpty")}</p>
      ) : (
        <RecentList rows={rows} />
      )}
    </Section>
  );
}
