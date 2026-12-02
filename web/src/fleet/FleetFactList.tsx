import type { ReactNode } from "react";
import type { MessageKey } from "@wolbachia/i18n";
import { useTranslation } from "react-i18next";
import { FactList } from "../components/kit/FactList";
export type FleetFact = readonly [MessageKey, ReactNode];
/** Record facts as label/value rows (kit `FactList`), the same in every history. */
export function FleetFactList({ facts }: { facts: readonly FleetFact[] }) {
  const { t } = useTranslation();
  return <FactList facts={facts.map(([key, value]) => ({ id: key, label: t(key), value }))} />;
}
