import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

// `bun run pages` sets ROADMUSE_PAGES: the one page is then prerendered to static HTML for the
// /roadmuse/ folder of GitHub Pages. Without it (bun run dev) the app is served from "/".
const pages = process.env["ROADMUSE_PAGES"] === "true";

export default defineConfig({
  ...(pages ? { base: "/roadmuse/" } : {}),
  define: { __ROADMUSE_BASE__: JSON.stringify(pages ? "/roadmuse" : "/") },
  server: { port: 8080 },
  plugins: [
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart({
      server: { entry: "server" },
      ...(pages
        ? {
            router: { basepath: "/roadmuse" },
            pages: [{ path: "/roadmuse/" }],
            prerender: { enabled: true, autoStaticPathsDiscovery: false },
          }
        : {}),
    }),
    viteReact(),
  ],
});
