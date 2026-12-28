import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  EyeOff,
  Mountain,
  Play,
  Route,
  Video,
} from "lucide-react";
import { Drives } from "./Drives";
import { Heading, Kicker, Serif, toTop } from "./parts";

const STEPS = [
  {
    title: "Pick two places",
    text: "Search for a town or an address, drop pins on the map, or bring your own GPX track.",
  },
  {
    title: "Choose your ride",
    text: "Car, scooter and bicycle each get their own route, their own seat and their own pace.",
  },
  {
    title: "See the road first",
    text: "Ride along in 3D or through real photographs, and jump to any bend, climb or tunnel.",
  },
];

function Steps() {
  return (
    <section className="border-t border-border px-(--edge) py-24 md:py-32">
      <Kicker>How it works</Kicker>
      <Heading>
        From an idea to the <Serif>driver’s seat</Serif> in three steps.
      </Heading>
      <ol className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="border-t border-border pt-6">
            <span className="font-display text-7xl leading-none text-primary italic">{i + 1}</span>
            <h3 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{s.title}</h3>
            <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const REAL = [
  {
    icon: Mountain,
    title: "The real land",
    text: "Open height data with aerial or satellite photographs laid on it, so ridges, lakes and valleys sit where they really are.",
  },
  {
    icon: Route,
    title: "The real road",
    text: "Routes from OpenStreetMap, with lanes, surface, speed limits, tunnels and bridges where the map knows them.",
  },
  {
    icon: Camera,
    title: "The photographed road",
    text: "Explore actual street photographs where available, with brief transitions and no invented depth. These are captured moments, not continuous video.",
  },
  {
    icon: Video,
    title: "Three ways to look",
    text: "Driver, outside and drone are approximate 3D simulations, not a reconstruction of every building or landmark. Set the time of day as you like.",
  },
  {
    icon: BookOpen,
    title: "A guide to the route",
    text: "Heights, steep parts, bends, tunnels and places to stop, each with its source.",
  },
  {
    icon: EyeOff,
    title: "Private by design",
    text: "No account, no tracking, no payment. Saved routes stay in this browser.",
  },
];

const LIMITS = [
  "Photographs appear only where somebody has published them. Elsewhere the 3D land leads.",
  "Fronts of houses are invented, and nearby grass, rocks and trees are added where only a satellite picture exists.",
  "Pictures and land can be older than today. The date of a street photograph is shown with it.",
  "Speeds and times are estimates. This is a preview, not navigation, so never use it while you drive.",
];

function Real() {
  return (
    <section className="border-t border-border px-(--edge) py-24 md:py-32">
      <Kicker>What you see</Kicker>
      <Heading>
        Real photographs. <Serif>Mapped</Serif> simulations.
      </Heading>
      <div className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-border ring-1 ring-border sm:grid-cols-2 lg:grid-cols-3">
        {REAL.map(({ icon: Icon, title, text }) => (
          <div key={title} className="bg-card p-7 transition-colors hover:bg-secondary md:p-9">
            <span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary">
              <Icon className="size-6" aria-hidden />
            </span>
            <h3 className="mt-6 text-xl font-bold tracking-[-0.03em]">{title}</h3>
            <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
          </div>
        ))}
      </div>

      <div className="mt-14 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <h3 className="text-2xl font-bold tracking-[-0.03em]">Honest limits</h3>
        <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {LIMITS.map((l) => (
            <li key={l} className="flex gap-3 leading-relaxed text-muted-foreground">
              <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
              {l}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CallToAction() {
  return (
    <section className="px-(--edge) pb-24">
      <div className="relative isolate overflow-hidden rounded-[2rem] bg-card px-7 py-16 text-center ring-1 ring-border md:py-24">
        <span className="absolute inset-0 -z-10 bg-glow" />
        <Heading>
          Your road is <Serif>next.</Serif>
        </Heading>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
          Any two places on Earth. Free, without an account, right in your browser.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              toTop();
              window.roadmuse?.plan();
            }}
            className="inline-flex h-14 cursor-pointer items-center gap-2.5 rounded-2xl bg-primary px-8 text-lg font-bold tracking-[-0.02em] text-primary-foreground transition hover:brightness-110 active:scale-[0.97]"
          >
            <Play className="size-4 fill-current" aria-hidden />
            Plan my route
          </button>
          <button
            type="button"
            onClick={() => window.roadmuse?.demo()}
            className="inline-flex h-14 cursor-pointer items-center gap-2.5 rounded-2xl bg-secondary px-8 text-lg font-bold tracking-[-0.02em] text-secondary-foreground ring-1 ring-border transition hover:bg-accent active:scale-[0.97]"
          >
            Try the Monaco circuit
            <ArrowUpRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
    </section>
  );
}

const SOURCES: [string, string][] = [
  ["© OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
  ["Valhalla", "https://valhalla.github.io/valhalla/"],
  ["Photon", "https://photon.komoot.io/"],
  ["OpenFreeMap", "https://openfreemap.org/"],
  ["Mapterhorn", "https://mapterhorn.com/attribution/"],
  ["Panoramax", "https://panoramax.fr/"],
  ["KartaView", "https://kartaview.org/"],
  ["Wikimedia Commons", "https://commons.wikimedia.org/"],
];

function Credits() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-8 border-t border-border px-(--edge) py-10 text-sm text-muted-foreground">
      <div className="flex items-center gap-2 text-2xl font-bold tracking-[-0.065em] text-foreground">
        <img src="/engine/assets/mark.svg" width={31} height={27} alt="" loading="lazy" />
        Roadmuse
      </div>
      <p className="max-w-3xl leading-relaxed">
        Built on open data:{" "}
        {SOURCES.map(([name, href], i) => (
          <span key={href}>
            {i > 0 ? " · " : ""}
            <a
              href={href}
              target="_blank"
              rel="noopener"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {name}
            </a>
          </span>
        ))}
        . The picture on the first screen is generated artwork.
      </p>
    </div>
  );
}

export function Discover() {
  return (
    <div className="bg-background text-foreground">
      <Drives />
      <Steps />
      <Real />
      <CallToAction />
      <Credits />
    </div>
  );
}
