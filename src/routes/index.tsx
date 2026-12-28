import { createFileRoute } from "@tanstack/react-router";
import { EngineShell } from "@/components/roadmuse/EngineShell";
import { Discover } from "@/components/roadmuse/Discover";

const TITLE = "Roadmuse — Drive any road in 3D before you go";
const DESCRIPTION =
  "Pick two places, choose a car, scooter or bicycle and preview the real road from the driver’s seat. Famous drives, real photos, no account needed.";

// No og:image here: the cover is a bundled file with a relative address, so hosting supplies the preview.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "theme-color", content: "#111c1a" },
      { name: "referrer", content: "strict-origin-when-cross-origin" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: "/engine/style.css" },
      { rel: "stylesheet", href: "/engine/ride.css" },
      { rel: "stylesheet", href: "/engine/real.css" },
      {
        rel: "preload",
        href: "/engine/assets/dm-700Bold.woff",
        as: "font",
        type: "font/woff",
        crossOrigin: "anonymous",
      },
    ],
  }),
  component: Index,
});

// One element for the whole life of the page: the shell around it must never render twice.
const DISCOVER = <Discover />;

function Index() {
  return <EngineShell>{DISCOVER}</EngineShell>;
}
