import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useLanguage } from "../../i18n/use-language";
import { EntityName } from "../../lookups/EntityName";
import { currentOvitrap } from "./point-history";
import type { PointPageData } from "./use-point-page";

const DECIMALS = 6;

/** Fixed decimals so the coordinates line up; "—" when missing. */
function coordinateFormat(language: string) {
  const number = new Intl.NumberFormat(language, {
    minimumFractionDigits: DECIMALS,
    maximumFractionDigits: DECIMALS,
  });
  return (value: number | undefined) => (value === undefined ? "—" : number.format(value));
}

/** Back to the quadrant record (the point page is only reachable with `quadrant.read`). */
function QuadrantLink({ code }: { code: string }) {
  return (
    <Link
      to="/quadrants/$code/versions"
      params={{ code }}
      className="text-action underline-offset-2 hover:underline"
    >
      {code}
    </Link>
  );
}

/** The ovitrap that is at the point now (only for who may see ovitraps). */
function useOvitrapFact(data: PointPageData): Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  if (!data.canSeeTraps) return [];
  const trap = currentOvitrap(data.ovitraps.data?.results ?? []);
  let value = t("pointPage.ovitrap.none");
  if (data.ovitraps.isLoading) value = "—";
  else if (trap)
    value = t("pointPage.ovitrap.installed", { code: trap.code, date: format(trap.device_time) });
  return [{ id: "ovitrap", label: t("pointPage.field.ovitrap"), value }];
}

/** Rail: block, quadrant, center, exact coordinates, since when, and the ovitrap there now. */
export function PointDataSection({ data }: { data: PointPageData }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const format = useFormatDateTime();
  const ovitrap = useOvitrapFact(data);
  const point = data.point.data;
  const quadrant = data.quadrant.data;
  if (!point || !quadrant) return null;
  const [lng, lat] = point.current_version?.location ?? [];
  const coordinate = coordinateFormat(language);
  const since = point.current_version ? format(point.current_version.effective_from) : "—";
  const quadrantLink = <QuadrantLink code={quadrant.code} />;
  const facts: Fact[] = [
    { id: "block", label: t("pointPage.field.block"), value: point.block_code ?? "—" },
    { id: "quadrant", label: t("pointPage.field.quadrant"), value: quadrantLink },
    {
      id: "center",
      label: t("pointPage.field.center"),
      value: <EntityName kind="center" id={quadrant.center} />,
    },
    { id: "lat", label: t("pointPage.field.latitude"), value: coordinate(lat) },
    { id: "lng", label: t("pointPage.field.longitude"), value: coordinate(lng) },
    { id: "since", label: t("pointPage.field.since"), value: since },
  ];
  return (
    <Section title={t("pointPage.data.title")}>
      <FactList facts={[...facts, ...ovitrap]} />
    </Section>
  );
}
