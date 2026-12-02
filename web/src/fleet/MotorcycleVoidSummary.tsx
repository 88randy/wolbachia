import { useTranslation } from "react-i18next";
import type { Fact } from "../components/kit/FactList";
import { useFormatDateTime } from "../format/use-format-date-time";
import { nameOrDash } from "../lookups/use-reference-names";
import type { Motorcycle } from "./fleet-query";
import { useFleetAuthor } from "./use-fleet-author";

/** The void facts of a motorcycle; empty when it is not voided. */
export function useVoidItems(motorcycle: Motorcycle): Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const author = useFleetAuthor();
  if (motorcycle.voided_at === null) return [];
  return [
    { id: "voidedAt", label: t("fleet.summary.voidedAt"), value: format(motorcycle.voided_at) },
    {
      id: "voidedBy",
      label: t("fleet.summary.voidedBy"),
      value: motorcycle.voided_by === null ? author(null) : nameOrDash(motorcycle.voided_by_name),
    },
    { id: "voidReason", label: t("common.fields.voidReason"), value: motorcycle.void_reason },
  ];
}
