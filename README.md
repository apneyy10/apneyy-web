# Apneyy Web

The public Apneyy website: discover local businesses across the US.
Angular 18, prerendered to static HTML, with a small server for the pages the build doesn't make. Its data comes from the Apneyy API (`apneyy-api`), which the
business portal `apneyy-crm` and the admin portal `apneyy-admin` use too.

## How it works

- **Browsing is served by the CDN.** Before each build, `scripts/build-data.mjs` reads every live
  listing, the approved events and the settings from the API and writes small JSON files to
  `public/data/`. Home, category, city and business pages all read those files.
- **Search asks the API.** `/search`, the suggestions under the search box and saved places come from
  MongoDB through `core/data/search.service.ts`, one page of 24 at a time, so a newly approved
  listing is found at once and the site never downloads the whole directory.
- **Every listing is a real page.** Each business, category and city is HTML, made by the build or on demand (see below), with
  title, description, canonical, Open Graph and JSON-LD (`LocalBusiness`, `BreadcrumbList`,
  `ItemList`, `FAQPage`, `WebSite` search box). `sitemap.xml` and `robots.txt` are generated too.
- **The API is used for the rest**: sign-in, saved places, reviews, reports, events, and a listing
  approved after the last build. `core/api/api.service.ts` makes every request and keeps the
  shopper signed in; the same file is used on all three sites.

## Commands

```bash
npm install
npm start               # needs the API on :8080; fetches data, then ng serve on :4200 (-- --port 4400)
npm run build           # fetches data, then builds + prerenders to dist/apneyy-web/browser
npm run data:sample     # use bundled sample listings
npm run images          # fetch stock photos listed in scripts/images/images.json
```

## Environment variables (build time)

| Variable | Default | Meaning |
| --- | --- | --- |
| `SITE_URL` | `https://apneyy.com` | Origin used for canonical URLs and the sitemap |
| `APNEYY_API_URL` | `apiUrl` in `environment.ts` | API the build reads listings from |
| `APNEYY_ON_DEMAND` | unset | `1` = the build makes only the main pages, `server.ts` the others. Set by `deploy/pages-on-demand.sh` |
| `APNEYY_SAMPLE_DATA` | unset | `1` = use the sample listings (preview environments) |
| `APNEYY_PRUNE_PHOTOS` | unset | `1` = delete `public/img/l` copies no listing uses any more (local runs) |

If the API can't be read, the build
reuses the listings the live site published last time (`/data/snapshot.json`). If that isn't
available either, the build stops so the current deployment stays live. It never switches to
sample data on its own.

Listing photos are downloaded once and saved as 480/960 px WebP in `public/img/l/`
(committed), so cards load ~40 KB instead of ~1.7 MB PNGs. New photos are converted during
the build; commit them after a local `npm run data` to keep builds fast.

## Pages on demand

With every page in the build, about 35,000 listings would reach Amplify's 5 GB limit. With `APNEYY_ON_DEMAND=1` the build makes about 6,000
pages however many listings there are: all categories, the 1,000 biggest cities and 4,000 listings (`PREBUILT` in `scripts/build-data.mjs`; those
with photos, hours or reviews first, then those in the biggest cities). When somebody opens another one, `server.ts` renders it with the same
Angular code and data shapes (`scripts/listing-shape.mjs`), and the CDN keeps it for a day or until the next deployment. So:

- A listing approved after the build has a complete page at once, for search engines too. One taken down can stay up to a day, or until the next build.
- An unknown address answers 404, and if the API is down the answer is 503, which search engines retry. Neither is kept.
- `scripts/hosting.mjs` lays the build out for Amplify's server hosting: `static/`, `compute/default/` and `deploy-manifest.json`.

Turn it on or off in **AWS CloudShell** with `bash deploy/pages-on-demand.sh on` (or `off`, or `on APP_ID` for a test app). The script changes the
app's hosting type, builds, sets the rewrite rules and checks the pages. Don't change only one of these by hand: they belong together.

The build still reads every listing for the lists and the sitemap. That was tried with 103,000 listings (about a minute, 175 MB of data); for millions, city
and category lists have to come from the API as well.

To try it locally: `APNEYY_ON_DEMAND=1 npm run build && npm run serve:ssr` (port 3000 answers as the server does, without the static files).

## AWS Amplify

Set `apiUrl` in `src/environments/environment.ts` to the deployed API; this site's address must be in
the API's `ALLOWED_ORIGINS`.

`amplify.yml` is included; output is `dist/apneyy-web/browser`. Without pages on demand it is static hosting (not SSR).

For static hosting, add this rewrite in **Amplify > Hosting > Rewrites and redirects** so listings approved after the
last build still open (the app asks the API):

| Source | Target | Type |
| --- | --- | --- |
| `</^[^.]+$/>` | `/index.csr.html` | 404 (Rewrite) |

Keeping the site fresh: create an **incoming webhook** in Amplify and
- give its URL to the admin portal (it triggers a rebuild after approving or editing a live listing), and
- save it as the GitHub secret `AMPLIFY_WEBHOOK_URL` for the nightly rebuild in `.github/workflows/nightly-rebuild.yml`.

After many listings go live at once (`deploy/publish-places.sh` in `apneyy-api`), search finds them right away, but the home page, category and city
lists and the sitemap need a rebuild. Start it once the script has finished, or those lists hold only part of them. Amplify refuses
an output over 5 GB; 18,591 listings make about 24,000 pages and 2.7 GB, unless pages are made on demand.

`ng build` prerenders only the fixed pages. `scripts/prerender.mjs` then does the ones in `prerender-routes.txt` (business, category, city)
and writes each to disk at once, because `ng build` keeps every page in memory and ran out of it on Amplify at 12,876 listings.

## UI notes

- Animations: View Transitions between pages (card photo morphs into the business header),
  scroll reveal, hero word rotation, stat count-up, carousels with snap, drag and autoplay,
  heart pop on save, skeleton loaders, toasts, bottom-sheet filters on mobile. All respect
  `prefers-reduced-motion`.
- Listings show as a list on phones (photo, address, Call button) and as tiles on bigger screens. The
  list/tile switch overrides that and is remembered in the browser. CSS picks the layout (`aslist:` and
  `listgrid:` in `tailwind.config.js`), so prerendered pages are right before scripts run.
- Ratings come only from published Apneyy reviews; other places say "No rating yet" and
  "Be the first one to review" (`#write-review` on a business page opens the form). Lists have the rating
  from the build or the search, and a business page updates it when its reviews load.
- Guided tours: a home tour and a search tour run once per browser; "Take the quick tour" in the
  footer replays them.
- Imagery: no emoji. Category, diet and hero pictures are Unsplash photos (Unsplash licence,
  free for commercial use) bundled in `public/img` as 3:2 WebP at 480/960/1440px, served with
  `srcset` and lazy loading through `<app-photo>`. A category without its own photo uses its
  group's photo. To add or swap one, put the Unsplash photo id in
  `scripts/images/images.json` and run `npm run images` (behind a proxy:
  `NODE_USE_ENV_PROXY=1`). Small icons are a Lucide subset in `shared/icons.ts`
  (`<app-icon name="phone" />`); category icons are Lucide names, and old emoji values in the
  admin catalog are ignored.
- A business without photos shows a photo for its category (`<category>`, `<category>-2`, ... in `images.json`) labelled "Sample photo", so it never looks
  like a picture of the place itself.
