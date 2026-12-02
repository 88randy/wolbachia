import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import { Section } from "../../components/kit/Section";
import { useFormatDate } from "../../format/use-formatters";
import { EmptyValue } from "../../ui/EmptyValue";
import type { PcrDetail } from "./pcr-api";
import { targetKey } from "./pcr-status";

function orDash(value: string | null | undefined) {
  return value ? value : <EmptyValue />;
}

/** Rail facts of a PCR test: the laboratory, the targets and who created and shipped it. */
export function PcrFacts({ batch }: { batch: PcrDetail }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const lab = batch.external_lab;
  const shipped = batch.shipped_at && formatDate(batch.shipped_at);
  return (
    <Section title={t("pcr.detail.facts")}>
      <FactList
        facts={[
          { id: "lab", label: t("pcr.col.lab"), value: lab.name },
          { id: "contact", label: t("pcr.detail.contact"), value: orDash(lab.contact) },
          { id: "address", label: t("pcr.detail.address"), value: orDash(lab.address) },
          {
            id: "targets",
            label: t("pcr.col.targets"),
            value: batch.targets.map((target) => t(targetKey(target))).join(" · "),
          },
          { id: "author", label: t("pcr.detail.createdBy"), value: orDash(batch.author_name) },
          { id: "created", label: t("pcr.detail.createdAt"), value: formatDate(batch.created_at) },
          { id: "shipped", label: t("pcr.col.shippedAt"), value: orDash(shipped) },
          ...(batch.notes
            ? [{ id: "notes", label: t("pcr.detail.notes"), value: batch.notes }]
            : []),
        ]}
      />
    </Section>
  );
}
