import { describe, expect, it } from "vitest";
import { drives, type Drive } from "@/data/drives";
import { coverage, coverageLabel, coverageNote, nearestPhotographed } from "@/lib/coverage";

const drive = (id: string): Drive => {
  const found = drives.find((d) => d.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe("photo coverage of a drive", () => {
  it("calls 80% and more full, anything less partial, and nothing none", () => {
    expect(coverage({ photos: 80 })).toBe("full");
    expect(coverage({ photos: 79 })).toBe("partial");
    expect(coverage({ photos: 1 })).toBe("partial");
    expect(coverage({})).toBe("none");
  });

  it("labels a drive without street photographs as a simulation, never as photos", () => {
    for (const id of ["amalfi", "sounion", "glockner"]) {
      expect(coverageLabel(drive(id))).toBe("3D simulation only");
      expect(coverageNote(drive(id))).toContain("approximate 3D simulation");
    }
    expect(coverageLabel(drive("riviera"))).toBe("Partial photos · ~40%");
    expect(coverageLabel(drive("verdon"))).toBe("Photos · ~100%");
  });

  it("says what kind of photographs a drive has and where they begin", () => {
    expect(coverageNote(drive("bigsur"))).toContain("forward dashcam photographs");
    expect(coverageNote(drive("stelvio"))).toContain("begin about 3 km in");
    expect(coverageNote(drive("paris"))).toContain("360° street photographs");
  });

  it("offers the closest drive that has photographs", () => {
    expect(nearestPhotographed(drive("sounion"), drives)?.drive.id).toBe("riviera");
    expect(nearestPhotographed(drive("glockner"), drives)?.drive.id).toBe("stelvio");
    expect(nearestPhotographed(drive("amalfi"), drives)?.drive.id).toBe("piana");
    const near = nearestPhotographed(drive("sounion"), drives);
    expect(near && near.km).toBeGreaterThan(15);
    expect(near && near.km).toBeLessThan(45);
  });

  it("gives every drive a starting point", () => {
    for (const d of drives) {
      expect(Math.abs(d.start[0])).toBeLessThanOrEqual(180);
      expect(Math.abs(d.start[1])).toBeLessThanOrEqual(90);
    }
  });
});
