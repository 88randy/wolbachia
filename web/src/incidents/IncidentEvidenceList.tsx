import { useTranslation } from "react-i18next";
import { Section } from "../components/kit/Section";
import { nameOrDash } from "../lookups/use-reference-names";
import { IncidentEvidenceDownload } from "./IncidentEvidenceDownload";
import type { Incident, IncidentScope } from "./incidents-query";

type Proof = Incident["evidence"][number];

function ProofItem({ scope, proof }: { scope: IncidentScope; proof: Proof }) {
  const { t } = useTranslation();
  const name = nameOrDash(proof.filename);
  const state =
    proof.is_readable && proof.is_verified
      ? "incidents.evidence.verified"
      : "incidents.evidence.restricted";
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="[overflow-wrap:anywhere]">{name}</span>
      <span className="text-ink-2">· {t(state)}</span>
      {proof.is_readable && <IncidentEvidenceDownload scope={scope} id={proof.id} name={name} />}
    </li>
  );
}

export function IncidentEvidenceList({
  scope,
  incident,
}: {
  scope: IncidentScope;
  incident: Incident;
}) {
  const { t } = useTranslation();
  return (
    <Section title={t("incidents.evidence.title")}>
      {incident.evidence.length === 0 ? (
        <p className="m-0 text-label text-ink-2">{t("incidents.evidence.empty")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-label text-ink">
          {incident.evidence.map((proof) => (
            <ProofItem key={proof.id} scope={scope} proof={proof} />
          ))}
        </ul>
      )}
    </Section>
  );
}
