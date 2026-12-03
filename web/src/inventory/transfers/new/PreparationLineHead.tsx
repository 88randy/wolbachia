import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "../../../ui/Button";
import { StatusBadge } from "../../../components/kit/StatusBadge";
import type { NewTransfer } from "./use-new-transfer";
import type { DraftLine } from "./transfer-draft";
import { preparationLabel } from "./preparation-label";

interface HeadProps {
  form: NewTransfer;
  line: DraftLine;
  index: number;
  isBlocked: boolean;
}

/** The item's name and code, its registry state (color + icon + text) and the remove action. */
export function PreparationLineHead({ form, line, index, isBlocked }: HeadProps) {
  const { t } = useTranslation();
  const choice = form.choices.get(line.choiceId);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span className="min-w-0 flex-1 text-label font-semibold break-words text-ink">
        {choice ? preparationLabel(choice, t) : ""}
      </span>
      <StatusBadge domain="transferDraftLine" state={isBlocked ? "blocked" : "ready"} />
      <Button
        variant="ghost"
        leadingIcon={<X aria-hidden="true" />}
        disabled={form.isBusy || form.isFrozen}
        aria-label={t("inventory.lineItems.remove", { number: index + 1 })}
        onClick={() => {
          form.removeLine(line.key);
        }}
      />
    </div>
  );
}
