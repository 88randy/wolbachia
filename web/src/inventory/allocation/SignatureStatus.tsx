import { useTranslation } from "react-i18next";
import { StatusBadge } from "@/components/kit/StatusBadge";
import type { signatureState } from "./reconciliation-equation";

type State = ReturnType<typeof signatureState> | "unassigned" | "sent";

/** Reports the real state only: pending, verified, or unknown when the reconciliation is unreadable. */
export function SignatureStatus({ state }: { state: State }) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("allocation.signature.title")}>
      <h3>{t("allocation.signature.title")}</h3>
      <StatusBadge domain="deliverySignature" state={state} />
    </section>
  );
}
