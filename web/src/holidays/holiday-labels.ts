import type { MessageKey } from "@wolbachia/i18n";
import type { HolidayEntry } from "./holiday-queries";

/** The seeded `name_key`s the web can translate; an unknown key falls back to the entry's text. */
const NAME_KEYS: Readonly<Record<string, MessageKey>> = {
  "holidays.name.newYear": "holidays.name.newYear",
  "holidays.name.constitutionDay": "holidays.name.constitutionDay",
  "holidays.name.benitoJuarezBirthday": "holidays.name.benitoJuarezBirthday",
  "holidays.name.laborDay": "holidays.name.laborDay",
  "holidays.name.independenceDay": "holidays.name.independenceDay",
  "holidays.name.revolutionDay": "holidays.name.revolutionDay",
  "holidays.name.christmas": "holidays.name.christmas",
  "holidays.name.executivePowerTransmission": "holidays.name.executivePowerTransmission",
};

export function holidayName(
  entry: Pick<HolidayEntry, "name_key" | "name">,
  t: (key: MessageKey) => string,
): string {
  const key = NAME_KEYS[entry.name_key];
  return key === undefined ? entry.name || entry.name_key : t(key);
}

export const PROBLEM_KEYS = {
  year: "holidays.problem.year",
  date: "holidays.problem.date",
  name: "holidays.problem.name",
  duplicate: "holidays.problem.duplicate",
} as const satisfies Record<string, MessageKey>;

export const SOURCE_KEYS = {
  national: "holidays.source.national",
  local: "holidays.source.local",
} as const satisfies Record<string, MessageKey>;
