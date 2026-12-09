import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Schemas } from "@wolbachia/api-client";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { nameOrDash } from "../../lookups/use-reference-names";
import { InlineNotice } from "../../ui/InlineNotice";

/**
 * A closed quadrant says so, who closed it and when ("inherited" when a newer version kept the
 * closure), and that saving never reopens it. The explicit "Open quadrant" action is the slot.
 */
export function ClosedQuadrantBanner({
  closure,
  action,
}: {
  closure: Schemas["VersionClosure"] | null;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <InlineNotice tone="warning" action={action}>
      <p className="font-semibold">{t("geography.closed.title")}</p>
      {closure && (
        <p>
          {t("geography.closed.by", {
            author: closure.created_by
              ? nameOrDash(closure.created_by_name)
              : t("closure.receipt.unknownAuthor"),
            time: format(closure.closed_at),
          })}
          {closure.inherited_from && ` ${t("geography.closed.inherited")}`}
        </p>
      )}
      <p>{t("geography.closed.stays")}</p>
    </InlineNotice>
  );
}
