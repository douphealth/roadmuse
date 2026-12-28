import { describe, expect, it } from "vitest";
import { drives } from "@/data/drives";
import { highlights } from "@/data/highlights";

describe("drive highlights", () => {
  it("every listed drive has its own highlights, and nothing else is listed", () => {
    expect(Object.keys(highlights).sort()).toEqual(drives.map((d) => d.id).sort());
  });
  it("each has a summary, three things to look out for and a tip", () => {
    for (const d of drives) {
      const h = highlights[d.id];
      expect(h?.summary.length, d.id).toBeGreaterThan(20);
      expect(h?.highlights.length, d.id).toBe(3);
      expect(h?.tip.length, d.id).toBeGreaterThan(20);
    }
  });
});
