import { describe, expect, it } from "vitest";
import { getBrazilDayRange } from "./brazilDate.js";

describe("getBrazilDayRange", () => {
  it("maps a Brazilian calendar day to its UTC interval", () => {
    const range = getBrazilDayRange("2026-12-09");
    expect(range.start.toISOString()).toBe("2026-12-09T03:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-10T03:00:00.000Z");
  });

  it("rejects malformed or impossible dates", () => {
    expect(() => getBrazilDayRange("09/12/2026")).toThrow();
    expect(() => getBrazilDayRange("2026-02-30")).toThrow();
  });
});
