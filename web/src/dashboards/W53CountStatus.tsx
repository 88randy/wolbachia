import { StatusBadge } from "@/components/kit/StatusBadge";

export function W53CountStatus({ isCurrent }: { isCurrent: boolean }) {
  return (
    <span className="font-mono uppercase">
      <StatusBadge domain="countCurrency" state={isCurrent ? "current" : "not_current"} />
    </span>
  );
}
