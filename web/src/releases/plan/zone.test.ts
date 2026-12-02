import { describe, expect, it } from "vitest";
import { pointInZone } from "./zone";

const SQUARE = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
    [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
      [4, 4],
    ],
  ],
};

describe("pointInZone", () => {
  it("accepts a point in the ring and refuses outside points and holes", () => {
    expect(pointInZone(SQUARE, [2, 2])).toBe(true);
    expect(pointInZone(SQUARE, [11, 2])).toBe(false);
    expect(pointInZone(SQUARE, [5, 5])).toBe(false);
  });
  it("refuses a missing or non polygon geometry", () => {
    expect(pointInZone(undefined, [1, 1])).toBe(false);
    expect(pointInZone({ type: "Point", coordinates: [1, 1] }, [1, 1])).toBe(false);
  });
});
