import { inject } from "@vercel/analytics";

/** Counts visits, without cookies, on the site at Vercel. Other builds, such
    as the one for GitHub Pages, leave this out. */
export function countVisits() {
  if (!import.meta.env.VITE_ON_VERCEL) return;
  inject(
    {
      // The page and puzzle after the "#" are nobody's business.
      beforeSend: (event) => ({ ...event, url: event.url.split("#")[0] ?? "" }),
    },
    import.meta.env.VITE_VERCEL_OBSERVABILITY_CLIENT_CONFIG,
  );
}
