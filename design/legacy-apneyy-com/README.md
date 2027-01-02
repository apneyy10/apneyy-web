# Legacy apneyy.com assets (reference)

Assets saved on 2026-12-07 from the old client site **https://www.apneyy.com/** (Next.js on Vercel, before this Angular build).
They live outside `public/`, so nothing here ships with the site or affects the build. Copy a file into `public/` (or into the
`scripts/images` pipeline) when you actually want to use it.

| Folder | What it is |
| --- | --- |
| `images/logow.png`, `logow.webp`, `favicon.png` | Old Apneyy logo (white) and favicon |
| `images/Cat/` | 12 category tiles: restaurant, cafe, grocery, salon, jewellery, doctor, law, plumber, home cleaner, auto, truck, temple |
| `images/webbg/1-7.jpg` | Home hero background slideshow |
| `images/why/1-9.jpg` | "Why Apneyy" section photos |
| `images/Promotion/1-5` | Promo banners |
| `images/avatar.png`, `like.png`, `nores.png`, `people.jpg`, `wel.jpg` | Misc UI images (`nores` = "no results") |
| `images/youtube-thumbnails/` | Thumbnails of the 4 YouTube videos on the old home page (file name = video id, `youtube.com/watch?v=<id>`) |
| `fonts/` | Lexend + Poppins woff2 (Google Fonts, SIL OFL) and the Google Fonts CSS |
| `css/` | Old site's compiled Tailwind CSS, for reference only |
| `screenshots/` | Full-page screenshots (1440px wide) of home, about, login, signup, forgot password, add review, search |

Notes
- Photos wider than 2560px (`webbg/`, `why/`, `Promotion/`) were scaled down to 2560px on the long side; everything else is the original file.
  Full-size originals are kept in the project files (`apneyy-com-assets.zip`).
- The old site's JavaScript bundles and HTML are deliberately **not** committed: the bundles contain a Mapbox secret token (`sk.…`)
  in plain client code. Whoever owns that Mapbox account should rotate it.
- Old site used a different Firebase project (`apneyy-7a8fb`); ours is `apneyy-5cb5d`.
