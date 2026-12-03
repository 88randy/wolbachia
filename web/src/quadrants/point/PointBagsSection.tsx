import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CardTable } from "../../components/kit/CardTable";
import type { CardTableColumn } from "../../components/kit/CardTable";
import { Section } from "../../components/kit/Section";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { BagCodeLink } from "../../lab/trace/BagCodeLink";
import { EmptyValue } from "../../ui/EmptyValue";
import { pointBags } from "./point-history";
import type { PointBag } from "./point-history";
import type { PointPageData } from "./use-point-page";
import { Struck } from "./Struck";
import { VoidedMark } from "./VoidedMark";

const struck = (bag: PointBag, value: ReactNode) => (
  <Struck isVoided={bag.voided !== null}>{value}</Struck>
);

function BagCode({ bag }: { bag: PointBag }) {
  return (
    <>
      <Struck isVoided={bag.voided !== null}>
        <BagCodeLink code={bag.code} />
      </Struck>
      {bag.voided && <VoidedMark reason={bag.voided.reason} />}
    </>
  );
}

function useBagColumns(): CardTableColumn<PointBag>[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  return [
    {
      id: "bag",
      header: t("pointPage.bags.bag"),
      fit: "nowrap",
      cell: (bag) => <BagCode bag={bag} />,
    },
    {
      id: "collected",
      header: t("pointPage.bags.collected"),
      fit: "nowrap",
      cell: (bag) => struck(bag, <time dateTime={bag.at}>{format(bag.at)}</time>),
    },
    {
      id: "by",
      header: t("pointPage.bags.by"),
      cell: (bag) => struck(bag, bag.by ?? <EmptyValue />),
    },
    {
      id: "week",
      header: t("pointPage.bags.week"),
      align: "end",
      cell: (bag) => struck(bag, bag.week),
    },
  ];
}

/** Related records: the bags that came from this point; each code opens the paddle's origin. */
export function PointBagsSection({
  data,
  showVoided,
}: {
  data: PointPageData;
  showVoided: boolean;
}) {
  const { t } = useTranslation();
  const columns = useBagColumns();
  const bags = pointBags(data.readings.data?.results ?? []).filter(
    (bag) => showVoided || bag.voided === null,
  );
  return (
    <Section title={t("pointPage.bags.title")} inset="flush">
      {bags.length === 0 && !data.readings.isLoading ? (
        <p className="m-0 px-5 py-4 text-label text-ink-2">{t("pointPage.bags.empty")}</p>
      ) : (
        <CardTable
          label={t("pointPage.bags.title")}
          columns={columns}
          rows={bags}
          rowKey={(bag) => bag.code}
        />
      )}
    </Section>
  );
}
