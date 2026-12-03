import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FactList } from "../../components/kit/FactList";
import type { Fact } from "../../components/kit/FactList";
import { useFormatDateTime } from "../../format/use-format-date-time";
import { useFormatNumber } from "../../format/use-formatters";
import { useCan } from "../../session/use-can";
import type { Release } from "./releases-query";

const LINK = "text-action underline-offset-2 hover:underline";

function PermitLink({ code }: { code: string }) {
  return (
    <Link to="/releases/permits/$code" params={{ code }} className={LINK}>
      {code}
    </Link>
  );
}

/** The lot and quadrant link to their records when the user may read them. */
function RelatedLink({ kind, code }: { kind: "lot" | "quadrant"; code: string }) {
  const can = useCan();
  if (kind === "lot")
    return can("lot.read") ? (
      <Link to="/inventory/lots/$code" params={{ code }} className={LINK}>
        {code}
      </Link>
    ) : (
      code
    );
  return can("quadrant.read") ? (
    <Link to="/quadrants/$code/versions" params={{ code }} className={LINK}>
      {code}
    </Link>
  ) : (
    code
  );
}

/** The facts of one release; codes, never ids. Permit, lot and quadrant link to their records. */
export function useReleaseFacts(): (release: Release) => Fact[] {
  const { t } = useTranslation();
  const format = useFormatDateTime();
  const formatNumber = useFormatNumber();
  return (release) =>
    (
      [
        [
          "permit",
          "releases.column.permit",
          <PermitLink key="permit" code={release.permit_code} />,
        ],
        [
          "lot",
          "releases.column.lot",
          <RelatedLink key="lot" kind="lot" code={release.lot_code} />,
        ],
        ["device", "releases.column.device", release.release_device_code],
        [
          "quadrant",
          "releases.column.quadrant",
          <RelatedLink key="quadrant" kind="quadrant" code={release.quadrant_code} />,
        ],
        ["quantity", "releases.column.quantity", formatNumber(Number(release.quantity))],
        ["device_time", "releases.detail.deviceTime", format(release.device_time)],
        ["received", "releases.detail.received", format(release.server_received_at)],
      ] as const
    ).map(([id, key, value]) => ({ id, label: t(key), value }));
}

export function ReleaseFacts({ release }: { release: Release }) {
  return <FactList facts={useReleaseFacts()(release)} />;
}
