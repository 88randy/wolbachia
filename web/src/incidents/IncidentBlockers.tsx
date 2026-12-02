import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import type { Incident } from "./incidents-query";
import { IncidentBlockerItem } from "./IncidentBlockerItem";

export function IncidentBlockers({ blockers }: Pick<Incident, "blockers">) {
  const { t } = useTranslation();
  return (
    <Section title={t("incidents.workspace.blocks")}>
      {blockers.length ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-label text-ink">
          {blockers.map((blocker) => (
            <IncidentBlockerItem key={blocker.id} blocker={blocker} />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-label text-ink-2">{t("incidents.workspace.noBlocks")}</p>
      )}
    </Section>
  );
}
