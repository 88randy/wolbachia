import { useTranslation } from "react-i18next";
import { Section } from "../../components/kit/Section";
import { DeliveryTable } from "./DeliveryTable";
import { DeliveryTimeline } from "./DeliveryTimeline";
import { SignatureStatus } from "./SignatureStatus";
import { SuggestionNotice } from "./SuggestionNotice";
import { compareDelivery } from "./delivery-compare";
import type { AssignmentPanelState } from "./use-assignment-panel";

function summaryLines(panel: AssignmentPanelState) {
  if (!panel.saved || panel.isEditable) return panel.draft.lines;
  return panel.saved.lines.map((line) => ({
    key: line.id,
    lotId: line.lot_id,
    lotCode: "",
    supplyVersionId: line.unit_version_id,
    quantity: line.quantity,
  }));
}

/** Beside the form: the suggestion compared with the delivery, its signature and its history. */
export function AssignmentSummary({ panel }: { panel: AssignmentPanelState }) {
  const { t } = useTranslation();
  const lines = summaryLines(panel);
  const rows = compareDelivery(panel.suggestion.data, lines);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Section title={t("allocation.assignment.summaryTitle")}>
        <div className="flex min-w-0 flex-col gap-4" aria-busy={panel.suggestion.isFetching}>
          <SuggestionNotice suggestion={panel.suggestion} />
          {rows.length > 0 ? (
            <DeliveryTable rows={rows} lots={panel.lots.data} lines={lines} />
          ) : (
            <p className="m-0 text-label text-ink-2">{t("allocation.assignment.summaryEmpty")}</p>
          )}
          <SignatureStatus state={panel.signature} />
        </div>
      </Section>
      {panel.saved && (
        <Section title={t("allocation.delivery.historyTitle")}>
          <DeliveryTimeline assignment={panel.saved} />
        </Section>
      )}
    </div>
  );
}
