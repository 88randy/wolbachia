import { useTranslation } from "react-i18next";
import { blockerKeys } from "../../inventory-fields";
import type { StockChoice } from "./transfer-draft";
export function PreparationSafety({ choice }: { choice: StockChoice | undefined }) {
  const { t } = useTranslation();
  if (!choice || choice.blocked_by.length === 0) return null;
  return (
    <div role="status">
      <p>{t("transfers.new.blocker.safety")}</p>
      <ul>
        {choice.blocked_by.map((blocker, index) => (
          <li key={`${blocker.code}:${String(index)}`}>
            {t(blockerKeys[blocker.code] ?? "inventory.blocker.unknown", blocker.params)}
          </li>
        ))}
      </ul>
    </div>
  );
}
