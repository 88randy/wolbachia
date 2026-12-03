import { Link } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { EntityName } from "../../lookups/EntityName";
import { maxGpsAccuracy } from "./permit-requirements";
import type { Permit, PermitVersion } from "./permits-query";

interface Input {
  permit: Permit;
  version: PermitVersion;
  t: TFunction;
  format: (iso: string) => string;
  /** Formats the end of the validity (a midnight end reads as its last day). */
  formatEnd: (iso: string) => string;
  /** Whether the quadrant code links to its record (`quadrant.read`). */
  canReadQuadrant: boolean;
}

function QuadrantValue({ code, isLinked }: { code: string; isLinked: boolean }) {
  if (!isLinked) return code;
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

/** Label and value of each fact of the current official version, in reading order. */
export function factRows(input: Input): [string, ReactNode][] {
  const { permit, version, t, format, formatEnd } = input;
  const meters = maxGpsAccuracy(version.requirements);
  const from = format(version.valid_from);
  const to = formatEnd(version.valid_to);
  return [
    [t("permits.detail.number"), version.number],
    [t("permits.detail.authority"), version.authority],
    [t("permits.detail.type"), permit.type_name ?? ""],
    [t("permits.detail.validity"), t("permits.column.validityCell", { from, to })],
    // The API gives the center id and code; the name comes from the center lookups.
    [t("permits.detail.center"), <EntityName key="center" kind="center" id={permit.center} />],
    [
      t("permits.detail.quadrant"),
      <QuadrantValue key="quadrant" code={permit.quadrant_code} isLinked={input.canReadQuadrant} />,
    ],
    [
      t("permits.detail.requirements"),
      meters === null ? "" : t("permits.types.requirement", { meters }),
    ],
    [t("permits.detail.attestation"), version.document_attestation],
  ];
}
