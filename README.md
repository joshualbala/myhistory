# myhistory — Family Migration Portfolio

A private, password-protected site that tells my family's migration story:

- **Globe** (`/globe`): a map that is a 3D globe when zoomed out and a street map when zoomed in, with pins for Mom, Dad and Me, a date-ordered timeline, and **Play story**, which flies from pin to pin.
- **Diary** (`/diary`): my writing as a page-flip book with paper sounds.

There is one **editor** (username and password), who can add, edit and delete everything. There is one **viewer** (the teacher), who uses a shared password and can only look. Every page, photo and API route needs a login.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Framer Motion · MapLibre GL (globe projection) with OpenFreeMap tiles · Drizzle ORM + Neon Postgres · Vercel Blob (private store) · jose · bcryptjs · react-pageflip · dnd-kit · howler.

> **Keep the GitHub repo private.** No content or secrets are stored in the code, but the spec requires a private repo.
> Content (pins, photos, diary text) lives only in the database and Blob store, never in git.

---

## 1. Local setup

You need Node 20+ and a Postgres database. Any local Postgres works (for example Postgres.app), or use the Neon database from Vercel.

```bash
npm install
cp .env.example .env.local        # then fill it in (see below)
npm run db:migrate                # creates the tables
npm run dev                       # http://localhost:3000
```

Fill in `.env.local`:

| Variable | What to put |
| --- | --- |
| `EDITOR_USERNAME` | Your editor login name |
| `EDITOR_PASSWORD_HASH` | Output of `npm run hash-password` (see below) |
| `VIEWER_PASSWORD_HASH` | Output of `npm run hash-password` for the teacher's password |
| `SESSION_SECRET` | 32+ random characters: `openssl rand -base64 48` |
| `DATABASE_URL` | Postgres URL, e.g. `postgres://you@localhost:5432/myhistory_dev` |
| `BLOB_READ_WRITE_TOKEN` | Leave empty locally. Photos are then saved in `./.data/uploads` (git-ignored). |

## 2. Setting the passwords

```bash
npm run hash-password
```

It asks for a password without showing it, then prints the bcrypt hash in two forms:

- **For Vercel**: paste the plain hash (`$2b$12$…`) as the variable's value in the dashboard.
- **For `.env.local`**: use the second form, which is quoted with each `$` escaped (`'\$2b\$12\$…'`). Next.js expands `$NAME` inside `.env` files, so an unescaped hash gets mangled and login always fails.

Run it twice: once for the editor password, once for the teacher's password.

> If you use `vercel env pull` to make `.env.local`, re-escape the two hashes afterward, for the same reason.

## 3. Deploying to Vercel

1. **Make the GitHub repo private**: GitHub → Settings → General → Danger Zone → Change visibility.
2. Push the repo, then in Vercel choose **Add New → Project** and import it. The framework preset is Next.js and the defaults are fine.
3. **Database**: Project → Storage → **Create Database → Neon** (Marketplace) → connect it to the project. This adds `DATABASE_URL`.
4. **Photos**: Project → Storage → **Create → Blob**, and choose **Private** access. This adds `BLOB_READ_WRITE_TOKEN`. The app reads photos with the server token and streams them through `/api/photos/[id]` only after checking the login. Raw Blob URLs never reach the browser.
5. **Environment variables** (Settings → Environment Variables, for Production and Preview): `EDITOR_USERNAME`, `EDITOR_PASSWORD_HASH`, `VIEWER_PASSWORD_HASH`, `SESSION_SECRET`.
6. **Create the tables in Neon** once, from your computer:
   ```bash
   vercel link
   vercel env pull .env.production.local      # contains DATABASE_URL
   DATABASE_URL="$(grep ^DATABASE_URL .env.production.local | cut -d= -f2- | tr -d '"')" npm run db:migrate
   rm .env.production.local
   ```
   Run it again whenever a new file appears in `drizzle/`.
7. Redeploy, open the site, sign in as the editor and add the real content.

## 4. Using the site

- **Sign in**: leave the username blank to use the teacher (viewer) password. Fill it in for the editor. Errors always say only "Wrong password", and 5 failed attempts from one IP lock it for 1 minute. Sessions last 7 days.
- **Home**: the editor can change the title and intro with **Edit intro**.
- **Globe**: pick Mom / Dad / Me (the link keeps the choice, e.g. `/globe?person=dad`). As the editor:
  - **Add pin**, then click the map, or **search a place** and pick a result. Zoom in first to place a pin on an exact street.
  - Only the year is required. Month and day are optional.
  - **How close should the map zoom?** Country, City, Neighborhood or Exact address. Clicking a pin, its timeline row, or reaching it in Play story zooms to that level. Search picks a sensible level for you.
  - **Highlight an area** (optional): a circle of a chosen radius, or the place's real outline (a city, neighborhood or park) when the search result has one in OpenStreetMap. It shows as a soft shaded area in the person's color.
  - Photos: drag and drop or choose several (JPEG, PNG, WebP, HEIC; up to 10 MB each). They are made upright, resized to 2000 px in the browser, and get a small thumbnail. Drag thumbnails in the form to reorder them; the first is the cover.
  - **Move pins**: drag a pin. It saves when you let go.
  - Click a pin, then **Edit** or **Delete** on its card.
- **Play story**: title card → each pin in date order (← → keys or Back / Next) → end card. Esc exits. Music fades in on **Begin**.
- **Map zoom**: the + / − buttons (bottom right), the scroll wheel, a trackpad pinch, or double-click. Drag to pan. The globe turns slowly while zoomed out and nothing is selected.
- **Diary pages** turn when you click a folded bottom corner, use the ← → buttons, or press the arrow keys. Dragging a page does nothing.
- **Diary**: **New entry** to paste text (blank lines start paragraphs; line breaks are kept), with a paper preview. Use **Edit** and **Delete** on an entry's first page or in **Manage entries**. Drag entries in **Manage entries** to reorder the book.
- The speaker button in the header mutes every sound and is remembered in this browser.

## 5. Security notes

- `src/proxy.ts` (Next.js 16's name for `middleware.ts`) redirects signed-out visitors to `/login` and returns 401 for `/api/*`. Only `/login`, `/api/auth/*`, `robots.txt` and the static sounds, fonts and background texture are open. The map library's worker script is served by `/maplibre-worker` (signed-in users only).
- Every route handler checks the session again, and every change also requires the editor role (otherwise 403) and a same-origin request.
- The session is a signed JWT (HS256, `SESSION_SECRET`) in an `httpOnly`, `secure`, `sameSite=lax` cookie. It holds only the role and the expiry.
- `X-Robots-Tag: noindex` on every response, and `robots.txt` disallows everything.
- Content never goes in `/public`.
- Map tiles, labels and the map style load from OpenFreeMap (`tiles.openfreemap.org`), so that service sees which map areas are viewed (not who, and nothing from this site's database). Place search goes through this app's server to OpenStreetMap Nominatim.

## 6. Project layout

```
src/proxy.ts                  request gate (login check)
src/app/login                 login page
src/app/(site)/               signed-in pages: / (intro), /globe, /diary
src/app/api/…                 auth, pins, photos, diary, settings, geocode
src/components/globe/         globe, timeline, pin card and form, Play story
src/components/diary/         page-flip book, paginator, entry form, reorder list
src/lib/                      sessions, auth checks, data access, validation, dates, storage
src/db/schema.ts              Drizzle schema (migrations in drizzle/)
scripts/hash-password.ts      prints bcrypt hashes
scripts/assets/               scripts that generated the background and audio
```

Data model: `pins` (with extra `detail`, `area_kind`, `area_radius_m` and `area_geojson` columns for the zoom level and highlighted area), `photos` (with an extra `thumb_path` for the small thumbnail), `diary_entries`, `site_settings` (one row). Pins sort by year, then month, then day, then creation time; a missing month or day sorts first within its year.

## 7. Assets, sources and licenses

| File | Source | License |
| --- | --- | --- |
| Map tiles and style (loaded at runtime) | [OpenFreeMap](https://openfreemap.org) "positron" style, recolored in `src/components/map/style.ts`; data © OpenStreetMap contributors, © OpenMapTiles | Free, no account; ODbL data, attribution shown on the map |
| Place search | OpenStreetMap Nominatim, through `/api/geocode` (1 request per second, cached) | Nominatim usage policy; ODbL data |
| `public/textures/watercolor.webp` | Watercolor page background painted by `scripts/assets/watercolor.mjs` (SVG noise filters) | Original work, no third-party rights |
| `public/audio/story.mp3` | Original music-box loop synthesized by `scripts/assets/audio.mjs` for this project | Original work, no third-party rights (free to use) |
| `public/audio/page-1.mp3` … `page-3.mp3` | Paper-flip sounds synthesized by the same script | Original work, no third-party rights |
| Fonts (Nunito, Caveat, Lora) | Google Fonts via `next/font` | SIL Open Font License 1.1 |

To use different music, replace `public/audio/story.mp3` with any royalty-free loop (for example from Pixabay Music or another CC0 source) and record its source and license in this table. To change the map colors, edit `MAP_COLORS` in `src/components/map/style.ts`.

To regenerate the assets: `npm i --no-save sharp`, then run `node scripts/assets/watercolor.mjs public/textures/watercolor.webp` and `node scripts/assets/audio.mjs <dir>` (this writes WAV files; convert them with `lame -V 4 x.wav x.mp3`).

## 8. Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:generate` | New migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:studio` | Browse the database |
| `npm run hash-password` | Print a bcrypt hash for a password |
