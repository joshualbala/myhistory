# myhistory — Family Migration Portfolio

A private, password-protected site that tells my family's migration story:

- **Globe** (`/globe`): a map that is a 3D globe when zoomed out and a street map when zoomed in, with one panel per person (it starts with Mom, Dad and Me; the editor can add, rename, recolor, reorder and remove them), a date-ordered timeline, and **Play story**, which flies from pin to pin.
- **Diary** (`/diary`): my writing as a page-flip book with paper sounds.

There is one **editor** (with their own password), who can add, edit and delete everything. There is one **viewer** (the teacher), who uses a shared password and can only look. Every page, photo and API route needs a login.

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
5. **Environment variables** (Settings → Environment Variables, for Production and Preview): `EDITOR_PASSWORD_HASH`, `VIEWER_PASSWORD_HASH`, `SESSION_SECRET`.
6. **Tables**: nothing to do. Every Vercel build runs `npm run vercel-build`, which applies any new migrations in `drizzle/` to `DATABASE_URL` before building the site.
7. Redeploy, open the site, sign in as the editor and add the real content.

## 4. Using the site

- **Sign in**: there is one password box. The editor password signs in as the editor, and the teacher (viewer) password signs in read-only. Errors always say only "Wrong password", and 5 failed attempts from one IP lock it for 1 minute. Sessions last 7 days.
- **Home**: the editor can change the title and intro with **Edit intro**.
- **Globe**: pick a person with the switch at the top (the link keeps the choice; old links like `/globe?person=dad` still work by name). As the editor:
  - **Edit panels** (next to the switch): rename a panel, pick its color, drag to reorder the switch, add a new person, or **Remove** one. Removing a panel deletes its pins and their photos, after a confirmation that says how many. Titles follow the name ("Lola’s Journey"; a panel called "Me" becomes "My Journey").
  - **Add pin**, then click the map, or **search an address or place** and pick a result: a street address, neighborhood, city, state or country. Zoom in first to place a pin on an exact street by clicking. In the pin form, **Find a different place** looks up a new location for a pin.
  - **When?** Only the year is required; month and day are optional. Choose **One date**, a **Date range** (from – to, each at any precision), or **Still going** (shown as "2015 – present"). The timeline and pin card show the range and how long it lasted.
  - **How close should the map zoom?** Country, State / region, City, Neighborhood or Exact address. Clicking a pin, its timeline row, or reaching it in Play story zooms to that level. Search picks a sensible level for you.
  - **Highlight an area** (optional): a circle of a chosen radius, or the place's real outline when the looked-up place has one in OpenStreetMap (a country, state, city, neighborhood or park). Looking up a broad place turns its outline on automatically. It shows as a soft shaded area in the person's color, and the map frames the whole area when the pin is opened.
  - **Reorder** (top of the timeline): drag the handles, or focus one and use Space and the arrow keys. Only events whose dates could overlap can swap places (for example "1998" and "June 1998", or a 1990 – 2005 stay and something in 2001); anything clearly earlier stays earlier. New pins, and pins whose start date changes, are slotted in by date.
  - Photos: drag and drop or choose several (JPEG, PNG, WebP, HEIC; up to 10 MB each). They are made upright, resized to 2000 px in the browser, and get a small thumbnail. Drag thumbnails in the form to reorder them; the first is the cover.
  - **Move pins**: drag a pin. It saves when you let go.
  - Click a pin, then **Edit** or **Delete** on its card.
- **Play story**: title card → each pin in date order (← → keys or Back / Next) → end card. Esc exits. Music fades in on **Begin**.
- **Map zoom**: the + / − buttons (bottom right), the scroll wheel, a trackpad pinch, or double-click. Drag to pan. The globe turns slowly while zoomed out and nothing is selected.
- **Diary pages** turn when you click a folded bottom corner, use the ← → buttons, or press the arrow keys. Dragging a page does nothing.
- **Show or hide the diary**: the **Visible to visitors** switch on the diary page (editor only). When it is off, the teacher has no Diary link or home card, `/diary` sends them home, and the diary API answers 404 for them. You can still read and edit it, and the header marks it "(hidden)".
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

Data model: `people` (the panels: name, color, order), `pins` (each belongs to a person; with extra `end_year`, `end_month`, `end_day` and `ongoing` for date ranges, `position` for the timeline order, and `detail`, `area_kind`, `area_radius_m` and `area_geojson` for the zoom level and highlighted area), `photos` (with an extra `thumb_path` for the small thumbnail), `diary_entries`, `site_settings` (one row). Timelines follow `position`, which starts in date order (year, then month, then day; a missing month or day sorts first within its year) and can be adjusted by hand where dates overlap.

## 7. Assets, sources and licenses

| File | Source | License |
| --- | --- | --- |
| Map tiles and style (loaded at runtime) | [OpenFreeMap](https://openfreemap.org) "positron" style, recolored in `src/components/map/style.ts`; data © OpenStreetMap contributors, © OpenMapTiles | Free, no account; ODbL data, attribution shown on the map |
| Place search | OpenStreetMap Nominatim, through `/api/geocode` (1 request per second, cached) | Nominatim usage policy; ODbL data |
| `public/textures/watercolor.webp` | Watercolor page background painted by `scripts/assets/watercolor.mjs` (SVG noise filters) | Original work, no third-party rights |
| `public/audio/story.mp3` | Original slow felt-piano piece with a soft pad and reverb (a 60-second loop), synthesized by `scripts/assets/audio.mjs` for this project | Original work, no third-party rights (free to use) |
| `public/audio/page-1.mp3` … `page-3.mp3` | Paper-flip sounds synthesized by the same script | Original work, no third-party rights |
| Fonts (Nunito, Caveat, Lora) | Google Fonts via `next/font` | SIL Open Font License 1.1 |

To use different music, replace `public/audio/story.mp3` with any royalty-free loop (for example from Pixabay Music or another CC0 source) and record its source and license in this table. To change the map colors, edit `MAP_COLORS` in `src/components/map/style.ts`.

To regenerate the assets: `npm i --no-save sharp`, then run `node scripts/assets/watercolor.mjs public/textures/watercolor.webp` and `node scripts/assets/audio.mjs <dir>` (this writes WAV files; convert them with `ffmpeg -i x.wav -q:a 5 x.mp3`).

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
