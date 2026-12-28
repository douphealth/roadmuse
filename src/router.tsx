import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Set by vite.config.ts: "/roadmuse" for the GitHub Pages build, "/" otherwise. A constant of its
// own, because reading import.meta.env here would copy every build variable into the shipped code.
declare const __ROADMUSE_BASE__: string;

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    basepath: __ROADMUSE_BASE__,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
