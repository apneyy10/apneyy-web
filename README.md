# Apneyy Web

The public Apneyy website: discover local businesses across the US.
Angular 18, prerendered to static HTML. Its data comes from the Apneyy API (`apneyy-api`), which the
business portal `apneyy-crm` and the admin portal `apneyy-admin` use too.

## How it works

- **Browsing is served by the CDN.** Before each build, `scripts/build-data.mjs` reads every live
  listing, the approved events and the settings from the API and writes small JSON files to
  `public/data/`. Home, category, city and business pages all read those files.
- **Search asks the API.** `/search`, the suggestions under the search box and saved places come from
  MongoDB through `core/data/search.service.ts`, one page of 10 at a time, so a newly approved
  listing is found at once and the site never downloads the whole directory.
- **Every listing is a real page.** Each business, category and city is prerendered to HTML with
  title, description, canonical, Open Graph and JSON-LD (`LocalBusiness`, `BreadcrumbList`,
  `ItemList`, `FAQPage`, `WebSite` search box). `sitemap.xml` and `robots.txt` are generated too.
- **City category pages** ("Grocery stores in Edison, NJ") take their title, description, questions and answers, and links to nearby
  cities from their own listings (`core/seo/city-category.ts`, `nearbyCities()` in the build). There are thousands of them, so none may
  promise something its listings don't have. Languages show only where a business told us about them, and are in the title only when at
  least one listing in five speaks them. The advice for each category is in `core/seo/category-advice.ts`.
- **The API is used for the rest**: sign-in, saved places, reviews, reports, events, quote requests and
  enquiries, and a listing approved after the last build. `core/api/api.service.ts` makes every request and keeps the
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
| `APNEYY_EXPORT_KEY` | unset | Key for reading every listing from the API. Set in Amplify; never commit it |
| `APNEYY_RAW_FILE` | unset | Read the listings from this JSON file instead of the API (local builds without the key) |
| `APNEYY_SAMPLE_DATA` | unset | `1` = use the sample listings (preview environments) |
| `APNEYY_PRUNE_PHOTOS` | unset | `1` = delete `public/img/l` copies no listing uses any more (local runs) |

If the API can't be read, the build stops so the current deployment stays live. It never switches to
sample data on its own.

**Taking turns.** Listings that rank the same change places once a day, at 09:00 UTC. The browser does it, so no build is needed:
`ties` in the category and city files says which listings are equal, and `takeTurns()` puts them in the day's order. Search does the
same sums in the API, so all three copies (`turns.util.ts`, `scripts/turns.mjs`, `apneyy-api/src/domain/turns.ts`) must stay the same.

**Against bulk copying.** Anyone can download what is under `public/`, so no file there may hold the whole directory, and a category's
pages end at 600 listings (`CATEGORY_MAX_CHUNKS` in `scripts/build-data.mjs`); city pages and search have the rest.
The API gives the full list only to a build that has `APNEYY_EXPORT_KEY`; `apneyy-api/deploy/deploy.sh` puts it in the Amplify app.

Listing photos are downloaded once and saved as 480/960 px WebP in `public/img/l/`
(committed), so cards load ~40 KB instead of ~1.7 MB PNGs. New photos are converted during
the build; commit them after a local `npm run data` to keep builds fast.

## AWS Amplify

Set `apiUrl` in `src/environments/environment.ts` to the deployed API; this site's address must be in
the API's `ALLOWED_ORIGINS`.

Static hosting (not SSR). `amplify.yml` is included; output is `dist/apneyy-web/browser`.

Add this rewrite in **Amplify > Hosting > Rewrites and redirects** so listings approved after the
last build still open (the app asks the API):

| Source | Target | Type |
| --- | --- | --- |
| `</^[^.]+$/>` | `/index.csr.html` | 404 (Rewrite) |

Keeping the site fresh: create an **incoming webhook** in Amplify and
- give its URL to the admin portal (it triggers a rebuild after approving or editing a live listing), and
- save it as the GitHub secret `AMPLIFY_WEBHOOK_URL` for the nightly rebuild in `.github/workflows/nightly-rebuild.yml`.

After many listings go live at once (`deploy/publish-places.sh` in `apneyy-api`), search finds them right away, but the home page, category and city
lists and the sitemap need a rebuild. Start it once the script has finished, or those lists hold only part of them. Amplify refuses
an output over 5 GB; 34,488 listings make about 39,000 pages and 4.4 GB, so this is close to full. Listings with neither phone nor street
get no page of their own in the build or the sitemap; the app opens them from `public/data/b/`.

`ng build` prerenders only the fixed pages. `scripts/prerender.mjs` then does the ones in `prerender-routes.txt` (business, category, city)
and writes each to disk at once, because `ng build` keeps every page in memory and ran out of it on Amplify at 12,876 listings.

## UI notes

- Animations: View Transitions between pages (card photo morphs into the business header),
  scroll reveal, hero word rotation, stat count-up, carousels with snap, drag and autoplay,
  heart pop on save, skeleton loaders, toasts, bottom-sheet filters on mobile. All respect
  `prefers-reduced-motion`.
- Listings show as a list on every screen. The list/tile switch changes that and is remembered in the browser. CSS picks the
  layout (`aslist:` and `listgrid:` in `tailwind.config.js`), so prerendered pages are right before any script runs.
- Every card and business page without an owner has a "Claim this business" button (`claimable`), which opens the business site.
- Anyone can submit an event, signed in or not. The team approves each one before it shows.
- Lists show 10 at a time with page numbers under them (`shared/pager.component.ts`, `core/util/pages.util.ts`). The page is in the
  address (`?page=2`), so Back, reload and sharing keep it. The numbers a phone has no room for are left out by CSS.
- Every business page has a form: "Get Quote" for insurance, catering, wedding and event businesses and real estate (the list is in
  `core/util/quotes.util.ts`), "Send Enquiry" for all others (`features/business/enquiry-dialog.component.ts`). Insurance has its own questions. No sign-in needed. The team reads them in the support portal and passes them
  on. The insurance types and coverage amounts are two lists in that file; the API keeps the text that was picked.
  City category pages have the same form in a box beside the listings (`features/business/ask-box.component.ts`). There it goes to
  the first three businesses at once, one request each, and the shopper can untick any of them.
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
- Owners: "Claim your business" on a listing opens `claim/<id>` on the business site. In the header, phone menu and footer it opens
  `find` there, where they look their business up first. A listing with an owner, or a place nobody owns, has no claim link
  (`claimable: false`).
- A business without photos shows a photo for its category (`<category>`, `<category>-2`, ... in `images.json`) labelled "Sample photo", so it never looks
  like a picture of the place itself.
