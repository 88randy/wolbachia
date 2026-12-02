import { useTranslation } from "react-i18next";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { Relocation } from "./relocations-query";
import { relocationFields } from "./relocation-snapshot";
export function RelocationSnapshot({ proposal }: { proposal: Relocation }) {
  const { t, i18n } = useTranslation();
  const format = useFormatDateTime();
  return (
    <>
      <StatusBadge domain="relocation" state={proposal.status} />
      <dl>
        {relocationFields(proposal, format, i18n.language).map(([key, value]) => (
          <div key={key}>
            <dt>{t(key)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {proposal.voided_at && (
        <p>
          {t("relocations.workspace.voided")} {proposal.void_reason_code} {proposal.void_reason}
        </p>
      )}
    </>
  );
}
