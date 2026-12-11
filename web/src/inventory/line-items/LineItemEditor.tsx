import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { TextField } from "../../forms/TextField";
import { Button } from "../../ui/Button";
import { Combobox } from "../../ui/Combobox";
import type { ComboboxOption } from "../../ui/Combobox";

export interface LineItem {
  /** Stable React key of the row. */
  key: string;
  /** The chosen lot (empty until chosen). */
  lotId: string;
  quantity: string;
}

/** What the editor needs to know about a lot: how much there is and in which unit. */
export interface LineChoice extends ComboboxOption {
  /** Already formatted, e.g. "400 piezas". */
  availableText?: string;
  unitText: string;
}

interface Props {
  idPrefix: string;
  items: readonly LineItem[];
  choices: readonly LineChoice[];
  /** Hide the "Disponible" column (deliveries and receiving have no stock to show). */
  showAvailable?: boolean;
  isDisabled?: boolean;
  /** Extra content under a row, e.g. the "photo of what is missing" field. */
  rowNote?: (item: LineItem) => ReactNode;
  emptyMessage?: ReactNode;
  /** The lot of each row is already decided (added by name or scan): show it as text. */
  isLotFixed?: boolean;
  onChange: (key: string, patch: Partial<LineItem>) => void;
  /** Without it there is no "add" button (the lots are added somewhere else). */
  onAdd?: () => void;
  onRemove: (key: string) => void;
}

interface RowContext {
  editor: Props;
  item: LineItem;
  index: number;
  choice: LineChoice | undefined;
  id: string;
}

function LotCell({ editor, item, index, choice, id }: RowContext) {
  const { t } = useTranslation();
  if (editor.isLotFixed)
    return (
      <span className="min-w-0 text-sm font-semibold text-ink [overflow-wrap:anywhere]">
        {choice?.label ?? "—"}
      </span>
    );
  return (
    <Combobox
      id={`${id}-lot`}
      value={item.lotId}
      options={editor.choices}
      ariaLabel={t("inventory.lineItems.lotOf", { number: index + 1 })}
      placeholder={t("inventory.option.choose")}
      disabled={editor.isDisabled}
      emptyMessage={editor.emptyMessage ?? t("inventory.lineItems.noLots")}
      onValueChange={(lotId) => {
        editor.onChange(item.key, { lotId });
      }}
    />
  );
}

function QuantityCell({ editor, item, index, choice, id }: RowContext) {
  const { t } = useTranslation();
  return (
    <div className="[&_label]:sr-only">
      <TextField
        id={`${id}-quantity`}
        label={t("inventory.lineItems.quantityOf", { number: index + 1 })}
        inputMode="decimal"
        value={item.quantity}
        disabled={editor.isDisabled || !choice}
        trailing={
          choice ? <span className="pr-3 text-label text-ink-2">{choice.unitText}</span> : undefined
        }
        onChange={(event) => {
          editor.onChange(item.key, { quantity: event.target.value });
        }}
      />
    </div>
  );
}

function LineRow(row: RowContext & { columns: string; showAvailable: boolean }) {
  const { t } = useTranslation();
  const { editor, item, index, choice, columns, showAvailable } = row;
  return (
    <li className="flex min-w-0 flex-col gap-2">
      <div className={`grid grid-cols-1 items-center gap-x-4 gap-y-2 ${columns}`}>
        <LotCell {...row} />
        {showAvailable && (
          <span className="min-w-0 text-sm text-ink-2 tabular-nums">
            {choice?.availableText ?? "—"}
          </span>
        )}
        <QuantityCell {...row} />
        <Button
          variant="ghost"
          aria-label={t("inventory.lineItems.remove", { number: index + 1 })}
          leadingIcon={<X aria-hidden="true" />}
          disabled={editor.isDisabled}
          onClick={() => {
            editor.onRemove(item.key);
          }}
        />
      </div>
      {editor.rowNote?.(item)}
    </li>
  );
}

function HeaderRow(props: { columns: string; showAvailable: boolean }) {
  const { t } = useTranslation();
  const header = "text-xs font-bold text-ink";
  return (
    <div className={`hidden items-end gap-x-4 sm:grid ${props.columns}`} aria-hidden="true">
      <span className={header}>{t("inventory.lineItems.lot")}</span>
      {props.showAvailable && <span className={header}>{t("inventory.lineItems.available")}</span>}
      <span className={header}>{t("inventory.lineItems.quantity")}</span>
      <span />
    </div>
  );
}

function AddLineButton(props: { isDisabled: boolean | undefined; onAdd: () => void }) {
  const { t } = useTranslation();
  return (
    <div>
      <Button
        variant="secondary"
        leadingIcon={<Plus aria-hidden="true" />}
        disabled={props.isDisabled}
        onClick={props.onAdd}
      >
        {t("inventory.lineItems.add")}
      </Button>
    </div>
  );
}

/**
 * The one line-item editor of the inventory module: header labels once, then one row per lot on a
 * single baseline: Lote | Disponible | Cantidad (unit as suffix) | quitar.
 */
export function LineItemEditor(props: Props) {
  const showAvailable = props.showAvailable ?? true;
  const columns = showAvailable
    ? "sm:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_2.5rem]"
    : "sm:grid-cols-[minmax(0,2.4fr)_minmax(0,1.2fr)_2.5rem]";
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <HeaderRow columns={columns} showAvailable={showAvailable} />
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {props.items.map((item, index) => (
          <LineRow
            key={item.key}
            editor={props}
            item={item}
            index={index}
            choice={props.choices.find((option) => option.value === item.lotId)}
            id={`${props.idPrefix}-${String(index)}`}
            columns={columns}
            showAvailable={showAvailable}
          />
        ))}
      </ul>
      {props.onAdd && <AddLineButton isDisabled={props.isDisabled} onAdd={props.onAdd} />}
    </div>
  );
}
