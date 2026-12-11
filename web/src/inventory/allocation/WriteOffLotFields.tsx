import { unitLabel } from "../unit-label";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { TextField } from "../../forms/TextField";
import { Combobox } from "../../ui/Combobox";
import { PiecePicker } from "./PiecePicker";
import type { WriteOffForm } from "./use-write-off-form";

type LotTarget = Extract<NonNullable<WriteOffForm["target"]>, { kind: "lot" }>;

function LocationField({ form, id }: { form: WriteOffForm; id: string }) {
  const { t } = useTranslation();
  const options = form.locations.map((location) => ({
    value: location.id,
    label: location.name,
    detail: location.code,
  }));
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${id}-location`} className="text-xs font-bold text-ink">
        {t("allocation.writeOff.fieldLocation")}
      </label>
      <Combobox
        id={`${id}-location`}
        value={form.locationId}
        options={options}
        placeholder={t("inventory.option.choose")}
        emptyMessage={t("inventory.option.noWarehouses")}
        onValueChange={(locationId) => {
          form.setLocationId(locationId);
          form.setPieceId("");
          form.setPieceUnitVersionId("");
        }}
      />
    </div>
  );
}

function PieceField({ form, target }: { form: WriteOffForm; target: LotTarget }) {
  const { t } = useTranslation();
  return (
    <>
      <PiecePicker
        key={`${target.lot.id}:${form.locationId}`}
        lotId={target.lot.id}
        locationId={form.locationId}
        value={form.pieceId}
        onChange={form.selectPiece}
      />
      <p className="m-0 text-right font-mono text-sm tabular-nums">{t("allocation.piece.one")}</p>
    </>
  );
}

function QuantityField({ form, id, unit }: { form: WriteOffForm; id: string; unit: string }) {
  const { t } = useTranslation();
  return (
    <div className="max-w-60">
      <TextField
        id={`${id}-quantity`}
        label={t("allocation.writeOff.fieldQuantity")}
        inputMode="decimal"
        required
        value={form.quantity}
        trailing={<span className="pr-3 text-label text-ink-2">{unitLabel(t, unit)}</span>}
        onChange={(event) => {
          form.setQuantity(event.target.value);
        }}
      />
    </div>
  );
}

/** How much leaves (in the supply unit) and the warehouse it leaves from. */
export function WriteOffLotFields({ form }: { form: WriteOffForm }) {
  const id = useId();
  if (form.target?.kind !== "lot") return null;
  const { supply_version: supply } = form.target.lot;
  return (
    <>
      <LocationField form={form} id={id} />
      {supply.identity_kind === "piece" ? (
        <PieceField form={form} target={form.target} />
      ) : (
        <QuantityField form={form} id={id} unit={supply.unit} />
      )}
    </>
  );
}
