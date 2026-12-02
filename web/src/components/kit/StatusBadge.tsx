import { statusOf } from "@wolbachia/i18n";
import type { StatusDomain, StatusOf } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { StatusPill } from "../../ui/StatusPill";

/** A state from the shared registry: tone color + tone icon + translated label. */
export function StatusBadge<D extends StatusDomain>({
  domain,
  state,
}: {
  domain: D;
  state: StatusOf<D> & string;
}) {
  const { t } = useTranslation();
  const status = statusOf(domain, state);
  if (status === undefined) return <StatusPill tone="neutral">{state}</StatusPill>;
  return <StatusPill tone={status.tone}>{t(status.labelKey)}</StatusPill>;
}
