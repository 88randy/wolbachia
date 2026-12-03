import { useCan } from "../../session/use-can";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { useFormatDateTime, useFormatValidityEnd } from "../../format/use-format-date-time";
import { PermitDocumentDownload } from "./PermitDocumentDownload";
import { factRows } from "./permit-fact-rows";
import type { Permit, PermitVersion } from "./permits-query";

/** Identity, validity and requirements of the current official version, and its document. */
export function PermitFacts({ permit, version }: { permit: Permit; version: PermitVersion }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatEnd = useFormatValidityEnd();
  const canReadQuadrant = useCan()("quadrant.read");
  const rows = factRows({ permit, version, t, format, formatEnd, canReadQuadrant });
  const document = {
    id: "document",
    label: t("permits.document.title"),
    value: (
      <PermitDocumentDownload
        permitId={permit.id}
        revision={version.revision}
        fileName={`${permit.code}-${String(version.revision)}`}
      />
    ),
  };
  return (
    <FactList
      facts={[
        ...rows.map(([label, value]) => ({ id: label, label, value: value || "—" })),
        document,
      ]}
    />
  );
}
