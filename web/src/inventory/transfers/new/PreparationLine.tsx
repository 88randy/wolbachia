import { cn } from "@/lib/utils";
import { PreparationLineHead } from "./PreparationLineHead";
import { PreparationQuantity } from "./PreparationQuantity";
import type { NewTransfer } from "./use-new-transfer";
import type { DraftLine } from "./transfer-draft";

/** One added lot or piece: what it is, whether it can go, its quantity, and remove. */
export function PreparationLine(props: { form: NewTransfer; line: DraftLine }) {
  const { form, line } = props;
  const index = form.draft.lines.indexOf(line);
  const isBlocked = (form.choices.get(line.choiceId)?.blocked_by.length ?? 0) > 0;
  return (
    <li
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-xl border p-4",
        isBlocked ? "border-critical-fg/40 bg-critical-bg" : "border-line",
      )}
    >
      <PreparationLineHead form={form} line={line} index={index} isBlocked={isBlocked} />
      <PreparationQuantity form={form} line={line} index={index} />
    </li>
  );
}
