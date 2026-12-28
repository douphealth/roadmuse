import { Camera, Heart, MapPin, Play, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Drive } from "@/data/drives";
import { highlights } from "@/data/highlights";
import { cn } from "@/lib/utils";

function HighlightsBlock({ drive }: { drive: Drive }) {
  const text = highlights[drive.id];
  if (!text) return null;
  return (
    <section className="rounded-2xl bg-secondary p-5 ring-1 ring-border">
      <h3 className="flex items-center gap-2 text-xs font-bold tracking-[0.17em] text-primary uppercase">
        <Sparkles className="size-4" aria-hidden />
        Highlights
      </h3>
      <p className="mt-3 text-lg leading-snug font-bold tracking-[-0.02em]">{text.summary}</p>
      <ol className="mt-4 space-y-3">
        {text.highlights.map((h, i) => (
          <li key={h} className="flex gap-3 leading-relaxed text-muted-foreground">
            <span
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary"
              aria-hidden
            >
              {i + 1}
            </span>
            {h}
          </li>
        ))}
      </ol>
      <p className="mt-4 border-t border-border pt-4 leading-relaxed">
        <span className="font-bold text-primary">Tip. </span>
        <span className="text-muted-foreground">{text.tip}</span>
      </p>
      <p className="mt-3 text-xs text-muted-foreground/80">
        Seasons and access rules change. Check closures and conditions before you go.
      </p>
    </section>
  );
}

export function DriveDetails({
  drive,
  favorite,
  onClose,
  onStart,
  onFavorite,
}: {
  drive: Drive | null;
  favorite: boolean;
  onClose: () => void;
  onStart: (id: string) => void;
  onFavorite: (id: string) => void;
}) {
  return (
    <Dialog open={!!drive} onOpenChange={(open) => !open && onClose()}>
      {drive ? (
        <DialogContent className="max-h-[92dvh] w-[min(36rem,94vw)] max-w-none gap-0 overflow-y-auto rounded-3xl border-border bg-card p-0 text-card-foreground sm:rounded-3xl">
          <div className="relative isolate aspect-video w-full overflow-hidden">
            <img
              src={`/engine/assets/drives/${drive.id}.webp`}
              alt=""
              width={480}
              height={270}
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            <span className="absolute inset-0 -z-10 bg-scrim" />
            <div className="absolute inset-x-6 bottom-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-background/70 px-3 py-1.5 text-xs font-bold backdrop-blur-md">
                <MapPin className="size-3.5 text-primary" aria-hidden />
                {drive.where}
              </span>
              <DialogTitle className="mt-2 text-4xl leading-tight font-bold tracking-[-0.05em]">
                {drive.name}
              </DialogTitle>
            </div>
          </div>
          <div className="space-y-5 p-6">
            <DialogDescription className="text-base leading-relaxed text-muted-foreground">
              {drive.note}. From {drive.from} to {drive.to}.
            </DialogDescription>
            {drive.photos ? (
              <p className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-3.5 py-2 text-sm font-bold text-primary">
                <Camera className="size-4" aria-hidden />
                {drive.photos > 97
                  ? "Real photos all the way"
                  : `Real photos on ${drive.photos}% of the road`}
              </p>
            ) : null}
            <HighlightsBlock drive={drive} />
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <button
                type="button"
                onClick={() => onStart(drive.id)}
                className="inline-flex h-14 cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-primary px-6 text-lg font-bold tracking-[-0.02em] text-primary-foreground transition hover:brightness-110 active:scale-[0.97]"
              >
                <Play className="size-4 fill-current" aria-hidden />
                Start this drive
              </button>
              <button
                type="button"
                aria-pressed={favorite}
                aria-label={
                  favorite
                    ? `Remove ${drive.name} from favorites`
                    : `Add ${drive.name} to favorites`
                }
                onClick={() => onFavorite(drive.id)}
                className={cn(
                  "grid size-14 cursor-pointer place-items-center rounded-2xl ring-1 transition active:scale-[0.95]",
                  favorite
                    ? "bg-primary/15 text-primary ring-primary/60"
                    : "bg-secondary text-foreground ring-border hover:bg-accent",
                )}
              >
                <Heart className={cn("size-6", favorite && "fill-current")} aria-hidden />
              </button>
            </div>
          </div>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
