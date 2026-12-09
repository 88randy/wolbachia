import { messages } from "@wolbachia/i18n";
import type { TFunction } from "i18next";
import { describe, expect, test } from "vitest";
import { permissionGroup, permissionLabel } from "./permission-labels";

const english = messages.en as Record<string, string>;
const t = ((key: string) => english[key] ?? key) as unknown as TFunction;
const exists = (key: string) => key in english;

describe("W65 labels of the #431 permission codes", () => {
  test.each([
    ["egg_count.void_any", "Void egg counts by any author", "laboratory"],
    ["reading.void", "Void readings", "operation"],
  ])("%s reads as words, never as its code", (code, label, group) => {
    expect(permissionLabel(code, t, exists)).toBe(label);
    expect(permissionGroup(code)).toBe(group);
  });
});
