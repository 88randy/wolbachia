import { describe, expect, it } from "vitest";
import { bodyOf, draftOf, draftProblem } from "./holiday-draft";

const seeded = { date: "2027-01-01", name_key: "holidays.name.newYear", name: "" };

describe("holiday draft", () => {
  it("starts a new revision from the in-force dates and sends the next revision base", () => {
    const draft = draftOf(2027, [seeded]);
    draft.rows.push({ key: 1, date: "2027-05-03", name_key: "", name: "  Fiesta  " });

    expect(draftProblem(draft)).toBeNull();
    expect(bodyOf(draft, 2)).toEqual({
      year: 2027,
      expected_revision: 2,
      dates: [seeded, { date: "2027-05-03", name_key: "", name: "Fiesta" }],
    });
  });

  it("refuses what the server would refuse", () => {
    const row = { key: 0, date: "2027-02-01", name_key: "", name: "X" };
    expect(draftProblem({ year: "", rows: [] })).toBe("year");
    expect(draftProblem({ year: "2027", rows: [{ ...row, date: "2028-01-01" }] })).toBe("date");
    expect(draftProblem({ year: "2027", rows: [{ ...row, name: " " }] })).toBe("name");
    expect(draftProblem({ year: "2027", rows: [row, { ...row, key: 1 }] })).toBe("duplicate");
  });
});
