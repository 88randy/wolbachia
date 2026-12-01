import type { Schemas } from "@wolbachia/api-client";
export const PREPARATION_ORIGIN = "33700000-0000-4000-8000-000000000007";
export const PREPARATION_DESTINATION = "33700000-0000-4000-8000-000000000008";
export const preparationLocations: Schemas["TransferPreparationLocation"][] = [
  {
    id: PREPARATION_ORIGIN,
    code: "WH-337",
    name: "Origin warehouse",
    revision: 1,
    version_id: "33700000-0000-4000-8000-000000000005",
  },
  {
    id: PREPARATION_DESTINATION,
    code: "DST-337",
    name: "Destination warehouse",
    revision: 1,
    version_id: "33700000-0000-4000-8000-000000000006",
  },
];
export const preparationStock: Schemas["TransferPreparationStock"] = {
  lot_id: "33700000-0000-4000-8000-000000000001",
  lot_code: "L-337",
  piece_id: "33700000-0000-4000-8000-000000000002",
  piece_code: "OT-337",
  piece_ordinal: 1,
  identity_kind: "piece",
  unit_version_id: "33700000-0000-4000-8000-000000000003",
  unit: "piece",
  supply_label: "Synthetic supply",
  lot_revision: 2,
  lot_version_id: "33700000-0000-4000-8000-000000000004",
  origin_version_id: preparationLocations[0]?.version_id ?? "",
  destination_version_id: preparationLocations[1]?.version_id ?? "",
  available: "1.000000",
  blocked_by: [],
};
