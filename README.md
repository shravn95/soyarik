# Soyarik (सोयरिक)

A multilingual (**Marathi · Hindi · English**) Mali community matrimonial matchmaking platform — built as a shared monorepo serving the live web application and Fastify/PostgreSQL backend, ready for a future React Native (Expo) mobile app.

## Live Deployment

- **Web App:** https://soyarik.vercel.app
- **API:** https://soyarik.onrender.com
- **Database Health:** https://soyarik.onrender.com/health/db

---

## Features Built So Far

- **Photo-First Card UI (Bumble-inspired layout):**
  - **Discover Swipe Deck:** Tall full-bleed portrait cards with `object-top` face framing, overlaid name/age/city/height/sub-caste caption, floating shortlist button, GPU-accelerated touch & mouse drag physics, live Pink (Like / Right) vs. Aqua-Teal (Skip / Left) edge gradients, undo, and keyboard shortcuts (`←`, `→`, `Z`, `S`, `Enter`).
  - **Directory Grid:** 4-column responsive `aspect-[3/4]` portrait card grid with overlaid identity badges, catalog serial numbers, and instant filtering.
  - **Profile Modal:** Two-column desktop split modal (sticky portrait hero + scrollable verbatim biodata sections) and vertical hero sheet on mobile, supporting multiple photos and direct messaging on claimed profiles.
  - **Shortlist & Liked:** Portrait thumbnails alongside personal family review notes.
- **Multilingual Search & Voice Search:**
  - Candidate name priority search across Marathi (`mr`), English transliteration, and phonetic matching (`pg_trgm`), plus pure serial-number lookup across catalogs (e.g., `Amravati #101`).
  - Secondary family match section for father, mother, and maternal family names.
  - Filter by category (Bride/Groom), catalog, sub-caste, work city, education, income, birth year, height, marital status, and disability flag.
  - Built-in Web Speech API voice search (`mr-IN`, `hi-IN`, `en-IN`) with Devanagari transcript cleanup.
- **Accounts, Privacy & Moderation:**
  - Direct one-click **Google OAuth** authentication via **Clerk** with auth-gated access behind a public landing page.
  - **Parent/Browser accounts** created immediately; **profile creation & claiming** existing book profiles go through an **Admin approval queue**.
  - Optional `hideContactUntilMatch` privacy toggle that masks phone numbers and address until matched.
- **Real-Time Messaging:**
  - Authenticated WebSocket chat (`/api/ws`) with automatic reconnection, exponential backoff, ping/pong heartbeats, and read receipts.
- **Data & Photo Pipeline:**
  - Excel directory importer seeding **675 unique candidates** (306 Brides, 369 Grooms; 10 duplicate rows audited & skipped) while keeping `null` fields strictly `null` and preserving original catalog text verbatim.
  - Zero-token local Python photo extractor ([`scripts/extract_photos.py`](scripts/extract_photos.py)) using pure `numpy` + `Pillow` with curve- and tilt-aware grid detection, extracting **685** crops with **0 flagged**.
  - Idempotent **Cloudinary** bulk uploader (`db:seed-photos`) storing `/upload/f_auto,q_auto/` URLs in PostgreSQL.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Monorepo** | `pnpm` workspaces + Turborepo + TypeScript |
| **Frontend** | React, Vite, Tailwind CSS v4, Framer Motion, TanStack Query, `i18next` |
| **Backend** | Fastify, WebSockets, Drizzle ORM, Zod |
| **Database** | PostgreSQL 16 (`pgcrypto` + `pg_trgm`) — Docker locally, **Neon** in prod |
| **Auth** | Clerk (Google OAuth) |
| **Photo Storage** | Cloudinary Free Tier (with R2 & local disk adapter fallbacks) |
| **Hosting** | Vercel (Web) · Render Docker (API) |

---

## Repository Structure

```text
soyarik/
├── apps/
│   ├── api/            # Fastify REST + WebSocket API & storage adapter (Dockerfile included)
│   └── web/            # React + Vite web client
├── packages/
│   ├── contracts/      # Shared Zod schemas & TypeScript API types
│   ├── db/             # Drizzle schema, migrations, Excel seed, photo uploader, admin CLI
│   ├── domain/         # Transliteration, phonetic matching & deck compatibility ranking
│   ├── i18n/           # Marathi, Hindi & English translation bundles
│   └── tsconfig/       # Shared TypeScript configs
├── scripts/
│   └── extract_photos.py   # Zero-token local Python PDF portrait extractor
├── ARCHITECTURE.md     # System & module architecture notes
├── DB_SCHEMA.md        # Detailed PostgreSQL schema reference
└── DEPLOYMENT.md       # Neon, Cloudinary, Render & Vercel deployment guide
```

*(Private data files in `data/` — `.xlsx`, `.pdf`, `extracted_photos/` — and `.env` are gitignored and never committed.)*

---

## Local Development Setup

### Prerequisites
- Node.js `>= 20`
- `pnpm@9.15.0`
- Docker (for local PostgreSQL 16)
- Python 3 with `numpy` and `Pillow` (only needed to re-run PDF photo extraction)

### 1. Install dependencies & configure env
```bash
pnpm install
cp .env.example .env
```
Fill in your local/dev values in `.env` (Clerk keys, optional Cloudinary credentials, and `DATABASE_URL`).

### 2. Start PostgreSQL & push schema
```bash
pnpm db:up
pnpm db:push
pnpm db:indexes
```

### 3. Seed candidate data (optional)
Drop your workbook inside `data/` and run:
```bash
pnpm db:seed:dry   # preview parsed rows & duplicates
pnpm db:seed       # insert unique candidates into Postgres
```

### 4. Start dev servers
```bash
pnpm dev
```
This runs the API and Web dev servers together via Turborepo.

---

## Common Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Run API + Web in dev mode |
| `pnpm build` | Build all packages and apps |
| `pnpm typecheck` | Typecheck the entire monorepo |
| `pnpm test` | Run domain unit tests |
| `pnpm db:up` / `pnpm db:down` | Start / stop local PostgreSQL container |
| `pnpm db:push` | Push Drizzle schema to Postgres |
| `pnpm db:indexes` | Apply `pg_trgm` and search indexes |
| `pnpm db:seed` | Import unique candidates from Excel workbook |
| `pnpm db:studio` | Open Drizzle Studio |
| `pnpm db:set-admin -- --clerk-id=user_...` | Promote a signed-in user to admin |
| `pnpm --filter @soyarik/db db:seed-photos -- --dry-run` | Preview candidate photo upload |
| `pnpm --filter @soyarik/db db:seed-photos` | Bulk upload extracted photos to Cloudinary & DB |

---

## Photo Extraction & Upload Pipeline

1. Extract raw page JPEGs from `data/book1.pdf`:
   ```bash
   mkdir -p data/extracted_photos/raw_pages
   pdfimages -j data/book1.pdf data/extracted_photos/raw_pages/p
   ```
2. Run the curve- and tilt-aware portrait extractor and review crops:
   ```bash
   python3 scripts/extract_photos.py
   ```
   Open `data/extracted_photos/review.html` in a browser to visually verify every crop.
3. Upload to Cloudinary & persist URLs in PostgreSQL (automatically skips duplicate rows and is safe to re-run):
   ```bash
   DATABASE_URL="<postgres-url>" pnpm --filter @soyarik/db db:seed-photos -- --dry-run
   DATABASE_URL="<postgres-url>" pnpm --filter @soyarik/db db:seed-photos -- --limit=5
   DATABASE_URL="<postgres-url>" pnpm --filter @soyarik/db db:seed-photos
   ```

---

## Further Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — system boundaries, API modules & search design
- [`DB_SCHEMA.md`](DB_SCHEMA.md) — tables, indexes, catalog mentions & privacy fields
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — manual production setup for Neon, Cloudinary, Render & Vercel

## Next Planned Phase

- **Phase 4 — Mobile App (`apps/mobile`):** React Native (Expo) app backed by the live API, reusing `@soyarik/contracts`, `@soyarik/domain`, and `@soyarik/i18n`.
