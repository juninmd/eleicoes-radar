import { describe, expect, test } from "bun:test";
import { brDateKey } from "./stats";

describe("brDateKey", () => {
  test("orders DD/MM/YYYY chronologically, keeping any time suffix", () => {
    const dates = ["02/10/2026", "30/08/2026", "01/10/2026 23:00:00", "02/10/2026 01:00:00"];
    expect([...dates].sort((a, b) => (brDateKey(a) < brDateKey(b) ? -1 : 1))).toEqual([
      "30/08/2026", "01/10/2026 23:00:00", "02/10/2026", "02/10/2026 01:00:00",
    ]);
    expect(brDateKey("")).toBe("");
    expect(brDateKey("2026-10-02")).toBe("2026-10-02");
  });
});
