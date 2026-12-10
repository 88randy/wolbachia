import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { StatusBadge } from "../components/kit/StatusBadge";
import { useCenterColumns } from "../data-table/center-column";
import type { DataTableColumn } from "../data-table/table-types";
import { MaskedRfc } from "./MaskedRfc";
import { hasNationalId, nationalIdKeys, useNationalIdType } from "./national-id";
import type { PeopleLookups } from "./use-people-lookups";
import type { Person } from "./users-query";

type Column = DataTableColumn<Person>;

const NAME: Column = {
  id: "display_name",
  headerKey: "users.column.name",
  cell: (person) => (
    <Link
      to="/settings/users/$id"
      params={{ id: person.id }}
      className="font-semibold text-action hover:underline"
    >
      {person.display_name}
    </Link>
  ),
};

/** The masked national ID column; none when the country has no definition (#462). */
function nationalIdColumns(type: string | null): Column[] {
  if (!type) return [];
  return [
    {
      id: "rfc",
      headerKey: nationalIdKeys(type).label,
      cell: (person) => <MaskedRfc hasRfc={hasNationalId(person, type)} type={type} />,
    },
  ];
}

const STATUS: Column[] = [
  {
    id: "status",
    headerKey: "users.column.status",
    cell: (person) => (
      <StatusBadge domain="user" state={person.is_active ? "active" : "inactive"} />
    ),
  },
];

/** W48 columns: name (opens W49), profiles, center, masked national ID (RFC) and status. */
export function useUserColumns(lookups: PeopleLookups): readonly Column[] {
  const type = useNationalIdType();
  const base = useMemo(() => {
    const profiles: Column = {
      id: "profiles",
      headerKey: "users.column.profiles",
      cell: (person) => lookups.profilesOf(person.membership_id) || "—",
    };
    return [
      NAME,
      ...(lookups.hasProfiles ? [profiles] : []),
      ...nationalIdColumns(type),
      ...STATUS,
    ];
  }, [lookups, type]);
  return useCenterColumns(base, (person) => person.center_id, {
    after: lookups.hasProfiles ? "profiles" : "display_name",
  });
}
