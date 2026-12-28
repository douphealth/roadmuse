import { useMemo, useState } from "react";
import { Box, Camera, Heart, MapPin, Play, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { drives, type Drive, type DriveKind } from "@/data/drives";
import { coverage, coverageLabel } from "@/lib/coverage";
import { setFavorite, useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";
import { DriveDetails } from "./DriveDetails";
import { Heading, Kicker, Serif, toTop } from "./parts";

export type Filter = "all" | "favorites" | "photos" | DriveKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All drives" },
  { id: "favorites", label: "Favorites" },
  { id: "photos", label: "Real photos" },
  { id: "mountain", label: "Mountains" },
  { id: "coast", label: "Coast" },
  { id: "canyon", label: "Canyons" },
  { id: "city", label: "City" },
];

export function matches(drive: Drive, filter: Filter, favorites: readonly string[] = []) {
  if (filter === "all") return true;
  if (filter === "favorites") return favorites.includes(drive.id);
  if (filter === "photos") return Boolean(drive.photos);
  return drive.kind === filter;
}

function startDrive(id: string) {
  toTop();
  window.roadmuse?.pick(id, true);
}

function toggle(drive: Drive, wasFavorite: boolean) {
  const kept = setFavorite(drive.id);
  if (!kept) toast("This browser does not let the app store favorites.");
  else
    toast(
      wasFavorite ? `${drive.name} removed from favorites` : `${drive.name} saved to favorites`,
    );
}

function DriveCard({
  drive,
  eager,
  favorite,
  onDetails,
}: {
  drive: Drive;
  eager: boolean;
  favorite: boolean;
  onDetails: () => void;
}) {
  return (
    <article className="group relative isolate aspect-[4/3] overflow-hidden rounded-3xl bg-card shadow-card ring-1 ring-border transition duration-300 focus-within:ring-primary/70 hover:-translate-y-1 hover:shadow-glow hover:ring-primary/70">
      <img
        src={`/engine/assets/drives/${drive.id}.webp`}
        alt=""
        width={480}
        height={270}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-0 -z-10 size-full object-cover transition duration-700 ease-out group-hover:scale-[1.07]"
      />
      <span className="absolute inset-0 -z-10 bg-scrim" />
      <button
        type="button"
        onClick={() => startDrive(drive.id)}
        aria-label={`Start ${drive.name}, ${drive.where}`}
        className="absolute inset-0 cursor-pointer rounded-3xl"
      />
      <span className="pointer-events-none absolute top-4 right-16 left-4 flex flex-wrap gap-2 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-3 py-1.5 backdrop-blur-md">
          <MapPin className="size-3.5 text-primary" aria-hidden />
          {drive.where}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5",
            coverage(drive) === "full"
              ? "bg-primary text-primary-foreground"
              : coverage(drive) === "partial"
                ? "bg-background/70 text-primary ring-1 ring-primary/60 backdrop-blur-md"
                : "bg-background/70 text-muted-foreground backdrop-blur-md",
          )}
        >
          {coverage(drive) === "none" ? (
            <Box className="size-3.5" aria-hidden />
          ) : (
            <Camera className="size-3.5" aria-hidden />
          )}
          {coverageLabel(drive)}
        </span>
      </span>
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={
          favorite ? `Remove ${drive.name} from favorites` : `Add ${drive.name} to favorites`
        }
        onClick={() => toggle(drive, favorite)}
        className={cn(
          "absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full backdrop-blur-md transition active:scale-90",
          favorite
            ? "bg-primary text-primary-foreground"
            : "bg-background/70 text-foreground hover:bg-background",
        )}
      >
        <Heart className={cn("size-5", favorite && "fill-current")} aria-hidden />
      </button>
      <span className="pointer-events-none absolute inset-x-5 bottom-5 flex items-end justify-between gap-4">
        <span className="min-w-0">
          <span className="block text-2xl leading-tight font-bold tracking-[-0.04em]">
            {drive.name}
          </span>
          <span className="mt-1 block text-sm leading-snug text-muted-foreground">
            {drive.note}
          </span>
          <button
            type="button"
            onClick={onDetails}
            aria-label={`Highlights of ${drive.name}`}
            className="pointer-events-auto mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-background/70 px-3.5 text-xs font-bold backdrop-blur-md transition hover:bg-background hover:text-primary"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            Highlights
          </button>
        </span>
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-foreground/10 ring-1 ring-foreground/30 backdrop-blur-md transition duration-300 group-hover:bg-primary group-hover:text-primary-foreground group-hover:ring-primary">
          <Play className="ml-0.5 size-4 fill-current" aria-hidden />
        </span>
      </span>
    </article>
  );
}

export function Drives() {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Drive | null>(null);
  const favorites = useFavorites();
  const shown = useMemo(() => {
    const list = drives.filter((d) => matches(d, filter, favorites));
    // favorites in the order they were saved, newest first
    return filter === "favorites"
      ? [...list].sort((a, b) => favorites.indexOf(a.id) - favorites.indexOf(b.id))
      : list;
  }, [filter, favorites]);
  const credited = drives.filter((d) => d.credit);

  return (
    <section id="drives" className="scroll-mt-8 px-(--edge) pt-24 pb-20 md:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="max-w-3xl">
          <Kicker>Famous drives</Kicker>
          <Heading>
            Roads worth <Serif>knowing</Serif> before you go.
          </Heading>
        </div>
        <p className="max-w-sm leading-relaxed text-muted-foreground">
          Tap a road and you are in the driver’s seat within seconds, with the vehicle you chose
          above. Tap the heart to keep it.
        </p>
      </div>

      <div role="group" aria-label="Filter drives" className="mt-10 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const count = drives.filter((d) => matches(d, f.id, favorites)).length;
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.id)}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full px-5 text-sm font-bold transition",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-accent",
              )}
            >
              {f.id === "favorites" ? (
                <Heart className={cn("size-4", count > 0 && "fill-current")} aria-hidden />
              ) : null}
              {f.label}
              <span className={cn("text-xs font-normal", active ? "opacity-70" : "opacity-60")}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {shown.length ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((drive, i) => (
            <DriveCard
              key={drive.id}
              drive={drive}
              eager={i < 3}
              favorite={favorites.includes(drive.id)}
              onDetails={() => setOpen(drive)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-3xl bg-card px-6 py-16 text-center ring-1 ring-border">
          <Heart className="mx-auto size-9 text-primary" aria-hidden />
          <p className="mt-4 text-2xl font-bold tracking-[-0.03em]">No favorites yet</p>
          <p className="mx-auto mt-2 max-w-md leading-relaxed text-muted-foreground">
            Tap the heart on any drive and it waits for you here the next time you open Roadmuse on
            this device.
          </p>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="mt-6 inline-flex h-11 cursor-pointer items-center rounded-full bg-secondary px-5 text-sm font-bold ring-1 ring-border transition hover:bg-accent"
          >
            Show all drives
          </button>
        </div>
      )}

      <details className="mt-8 text-sm text-muted-foreground">
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4 hover:text-foreground">
          Who took these pictures
        </summary>
        <p className="mt-2 max-w-5xl leading-relaxed">
          {credited.map((d, i) => (
            <span key={d.id}>
              {i > 0 ? " · " : ""}
              {d.name}:{" "}
              <a
                href={d.credit?.page}
                target="_blank"
                rel="noopener"
                className="underline underline-offset-2 hover:text-foreground"
              >
                {d.credit?.author}
              </a>
              , {d.credit?.licence} ({d.credit?.source}, cropped)
            </span>
          ))}
        </p>
      </details>

      <DriveDetails
        drive={open}
        favorite={!!open && favorites.includes(open.id)}
        onClose={() => setOpen(null)}
        onOpen={setOpen}
        onStart={(id) => {
          setOpen(null);
          startDrive(id);
        }}
        onFavorite={(id) => {
          const d = drives.find((x) => x.id === id);
          if (d) toggle(d, favorites.includes(id));
        }}
      />
    </section>
  );
}
