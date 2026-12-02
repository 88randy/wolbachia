import { useTranslation } from "react-i18next";
import { RowQuickView } from "../../components/kit/RowQuickView";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { nameOrDash } from "../../lookups/use-reference-names";
import type { PermitType } from "./permits-query";
import { permitTypeRequirement } from "./use-permit-type-columns";

/** The permit type in `?peek=<code>`: name, requirement and who created it (types are immutable). */
export function PermitTypeQuickView(props: { rows: readonly PermitType[]; isLoading: boolean }) {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return (
    <RowQuickView
      {...props}
      kind={t("permits.types.title")}
      codeOf={(row) => row.code}
      facts={(row) => [
        { id: "name", label: t("permits.types.columnName"), value: row.name },
        {
          id: "requirement",
          label: t("permits.types.columnRequirement"),
          value: permitTypeRequirement(row, t),
        },
        {
          id: "author",
          label: t("scheduling.risk.createdBy"),
          value: nameOrDash(row.created_by_name),
        },
        { id: "created", label: t("permits.types.columnCreated"), value: format(row.created_at) },
      ]}
    />
  );
}
