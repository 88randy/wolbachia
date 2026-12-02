import { statusOf, UNKNOWN_STATUS } from "@wolbachia/i18n";
import type { StatusDomain } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { StatusPill } from "../../ui/StatusPill";

/**
 * The only way to render a state: tone color + tone icon + translated label from the shared
 * registry. A state the registry does not know (a newer server) reads "Unknown status".
 */
export function StatusBadge({ domain, state }: { domain: StatusDomain; state: string }) {
  const { t } = useTranslation();
  const status = statusOf(domain, state) ?? UNKNOWN_STATUS;
  return <StatusPill tone={status.tone}>{t(status.labelKey)}</StatusPill>;
}
