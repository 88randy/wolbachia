import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import type { Release } from "./releases-query";

const LINK = "text-action underline-offset-2 hover:underline";

function PermitLink({ code }: { code: string }) {
  return (
    <Link to="/releases/permits/$code" params={{ code }} className={LINK}>
      {code}
    </Link>
  );
}

/** The facts of one release; codes, never ids. The permit links to its record. */
export function useReleaseFacts(): (release: Release) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatNumber = useFormatNumber();
  return (release) => [
    {
      id: "permit",
      label: t("releases.column.permit"),
      value: <PermitLink code={release.permit_code} />,
    },
    { id: "lot", label: t("releases.column.lot"), value: release.lot_code },
    { id: "device", label: t("releases.column.device"), value: release.release_device_code },
    { id: "quadrant", label: t("releases.column.quadrant"), value: release.quadrant_code },
    {
      id: "quantity",
      label: t("releases.column.quantity"),
      value: formatNumber(Number(release.quantity)),
    },
    {
      id: "device_time",
      label: t("releases.detail.deviceTime"),
      value: format(release.device_time),
    },
    {
      id: "received",
      label: t("releases.detail.received"),
      value: format(release.server_received_at),
    },
  ];
}

export function ReleaseFacts({ release }: { release: Release }) {
  return <FactList facts={useReleaseFacts()(release)} />;
}
