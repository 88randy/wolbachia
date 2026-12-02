import { StatusBadge } from "@/components/kit/StatusBadge";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RecordPage } from "../components/kit/RecordPage";
import { Section } from "../components/kit/Section";
import { RecordHistoryRail } from "../discovery/RecordHistoryRail";
import { InlineNotice } from "../ui/InlineNotice";
import { CardSkeleton } from "../ui/CardSkeleton";
import { ErrorState } from "../ui/ErrorState";
import { Button } from "../ui/Button";
import { NotFoundState } from "../states/NotFoundState";
import { PrintLabelLink } from "../labels/PrintLabelLink";
import { InventoryEditGate } from "./InventoryEditGate";
import { InventoryFacts } from "./InventoryFacts";
import { InventoryContextNotice } from "./InventoryContextNotice";
import { RetireSupply } from "./RetireSupply";
import { LotSafetySummary } from "./lots/LotSafetySummary";
import { LocationStock } from "./locations/LocationStock";
import { useInventoryRecord } from "./use-inventory-record";
import type { InventoryRecordModel } from "./use-inventory-record";
import type { InventoryKind, InventoryRecord as RecordValue } from "./inventory-links";

const KIND = {
  supplies: { type: "supply", label: "discovery.typeOne.supply" },
  lots: { type: "lot", label: "discovery.typeOne.lot" },
  locations: { type: "location", label: "discovery.typeOne.location" },
} as const;
const PRINTABLE = { lots: "lot", locations: "location" } as const;

interface ContentProps {
  kind: InventoryKind;
  model: InventoryRecordModel;
  record: RecordValue;
}

/** Lot (W10 read mode), supply (W8) and location (W11) records on the kit record template. */
export function InventoryRecord({ kind }: { kind: InventoryKind }) {
  const model = useInventoryRecord(kind);
  const retry = () => {
    void model.query.refetch();
  };
  if (model.query.isPending || model.query.isPlaceholderData) return <CardSkeleton />;
  if (model.custody && (model.query.isError || !model.record))
    return <InventoryContextNotice state="unavailable" onRetry={retry} />;
  if (model.query.isError) return <ErrorState onRetry={retry} />;
  if (!model.record) return <NotFoundState />;
  return <RecordContent kind={kind} model={model} record={model.record} />;
}

function recordTitle(record: RecordValue): string {
  if ("label" in record) return record.label;
  if ("name" in record) return record.name;
  return record.supply_version.label;
}

function RecordStatus({ record }: { record: RecordValue }) {
  if ("status" in record) return <StatusBadge domain="lot" state={record.status} />;
  if ("is_active" in record)
    return <StatusBadge domain="location" state={record.is_active ? "active" : "inactive"} />;
  return null;
}

/** Editable: the form (its own card and sticky footer). Read-only: the record's facts. */
function RecordMain(props: ContentProps & { onSaved: () => void; refresh: () => void }) {
  const { t } = useTranslation();
  const { kind, model, record } = props;
  return (
    <>
      {model.editable ? (
        <InventoryEditGate
          kind={kind}
          record={record}
          isVerifying={model.query.isFetching}
          onSaved={props.onSaved}
        />
      ) : (
        <Section title={t("inventory.section.currentRecord")}>
          <InventoryFacts record={record} />
        </Section>
      )}
      {"geometry" in record && <LocationStockSection record={record} />}
    </>
  );
}

function LocationStockSection({ record }: { record: Extract<RecordValue, { geometry: unknown }> }) {
  const { t } = useTranslation();
  return (
    <Section title={t("inventory.section.stockAndMovements")}>
      <LocationStock location={record} />
    </Section>
  );
}

function RecordActions({ kind, model, record, refresh }: ContentProps & { refresh: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      {!model.readonly && (
        <RetireSupply record={record} verifying={model.query.isFetching} refresh={refresh} />
      )}
      {kind !== "supplies" && <PrintLabelLink kind={PRINTABLE[kind]} code={record.code} />}
      <Button variant="secondary" onClick={refresh}>
        {t("inventory.action.refresh")}
      </Button>
    </>
  );
}

/** Custody reads explain once what the facts mean; a save confirms in place. */
function RecordNotices({ custody, saved }: { custody: boolean; saved: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {custody && (
        <InlineNotice tone="info">
          <p className="m-0 font-medium">{t("inventory.context.readonly")}</p>
          <p className="m-0">{t("inventory.context.safety")}</p>
          <p className="m-0">{t("inventory.context.balance")}</p>
        </InlineNotice>
      )}
      {saved && <InlineNotice tone="success">{t("inventory.state.saved")}</InlineNotice>}
    </>
  );
}

function RecordContent(props: ContentProps) {
  const { t } = useTranslation();
  const [saved, setSaved] = useState(false);
  const { kind, model, record } = props;
  const refresh = () => {
    void model.query.refetch();
  };
  return (
    <RecordPage
      kind={t(KIND[kind].label)}
      code={record.code}
      status={<RecordStatus record={record} />}
      subtitle={recordTitle(record)}
      actions={<RecordActions {...props} refresh={refresh} />}
      notices={<RecordNotices custody={model.custody} saved={saved} />}
      rail={"supply_version" in record && <LotSafetySummary lot={record} />}
      history={<RecordHistoryRail type={KIND[kind].type} code={record.code} />}
    >
      <RecordMain
        {...props}
        onSaved={() => {
          setSaved(true);
        }}
        refresh={refresh}
      />
    </RecordPage>
  );
}
