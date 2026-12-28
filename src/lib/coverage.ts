import type { Drive } from "@/data/drives";

/** How much of a drive is shown in real street photographs: most of it, part of it, or none. */
export type Coverage = "full" | "partial" | "none";

export const FULL_FROM = 80;
/** A drive counts as a photographed alternative from this share upwards. */
export const WORTH_FROM = 40;

export function coverage(drive: Pick<Drive, "photos">): Coverage {
  const share = drive.photos ?? 0;
  return share >= FULL_FROM ? "full" : share > 0 ? "partial" : "none";
}

const KIND: Record<NonNullable<Drive["photoType"]>, string> = {
  "360": "360° street photographs",
  dashcam: "forward dashcam photographs",
  mixed: "360° and dashcam photographs",
};

/** The short label on a drive card. */
export function coverageLabel(drive: Pick<Drive, "photos">): string {
  const kind = coverage(drive);
  if (kind === "none") return "3D simulation only";
  return `${kind === "full" ? "Photos" : "Partial photos"} · ~${drive.photos}%`;
}

/** The plain sentences in a drive's details: what is real, what is simulated. */
export function coverageNote(drive: Drive): string {
  const kind = coverage(drive);
  if (kind === "none")
    return "No street photographs of this road were found on the open photo services the app uses. The whole ride is an approximate 3D simulation: the road's shape, its hills and the aerial ground are real, buildings and trees are generic.";
  const what = KIND[drive.photoType ?? "360"];
  const from = drive.photosFrom
    ? ` They begin about ${drive.photosFrom} km in; a “Skip to photos” button takes you there.`
    : "";
  const rest =
    kind === "full"
      ? " Short gaps are filled by an approximate 3D simulation."
      : " The rest of the road is an approximate 3D simulation, labelled as such, and you can skip ahead to the next photographed stretch.";
  return `About ${drive.photos}% of this road is shown in ${what}.${from}${rest}`;
}

const RAD = Math.PI / 180;
export function kmBetween(a: [number, number], b: [number, number]): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The closest other drive with a worthwhile share of street photographs, for drives that have few or none. */
export function nearestPhotographed(
  drive: Drive,
  all: readonly Drive[],
): { drive: Drive; km: number } | null {
  let best: { drive: Drive; km: number } | null = null;
  for (const other of all) {
    if (other.id === drive.id || (other.photos ?? 0) < WORTH_FROM) continue;
    const km = kmBetween(drive.start, other.start);
    if (!best || km < best.km) best = { drive: other, km };
  }
  return best;
}
