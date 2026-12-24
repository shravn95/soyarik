# Soyarik (`सोयरिक`) — System Architecture

> **Status:** Chunks 0–19 Complete (Web + API ready for free-tier deploy; Expo mobile app next)  
> **Scope:** Mali Community Bilingual Matrimony Platform (Web-first + shared backend for React Native Expo app)

---

## 1. Product Summary

Soyarik modernizes Mali community melawa matrimony directories (currently seeded with **Amravati 26-27**, `675` unique candidates: `306` Brides / `युवती`, `369` Grooms / `युवक`, `1,621` phone rows; schema supports additional catalogs like Shegaon and Pune) into a fast, interactive matchmaking platform.

**Core Goals:**
- Spend less time sifting through books — surface the **right matches first** using expectation-driven scoring (`0–100`).
- Keep **full candidate details verbatim** (missing fields stay strictly `null`).
- Support a **majority Marathi & rural audience** with **Marathi (`mr`), Hindi (`hi`), and English (`en`)** UI plus **voice search** (`mr-IN` / `hi-IN` / `en-IN`).
- Protect community trust via **manual admin approval** for new self-submitted profiles and claims on book-seeded profiles.

---

## 2. Implemented Technology Stack

| Layer | Choice | Notes |
|---|---|---|
| **Monorepo** | **Turborepo + `pnpm@9.15.0` workspaces** | Shares Zod contracts, domain logic, DB schema, and i18n dicts across Web, API, and future Mobile. |
| **Web App (`apps/web`)** | **Vite 6 + React 19 + TypeScript + TanStack Query** | Fast SPA with Framer Motion swipe deck, centered glass modal, sliding liquid-glass nav tabs, and direct Google OAuth callback (`/sso-callback`). |
| **Design System** | **Tailwind CSS v4 + Dribbble × Color Hunt Palette** | Pure `#FFFFFF` canvas, bold `Plus Jakarta Sans` / `Noto Sans Devanagari` (`400–800`), `#0D0C22` ink-black primary buttons, `#EA4C89` Dribbble pink highlights, and `#9ED3DC` / `#F7FFE0` / `#FCB7C7` / `#CA6180` semantic palette accents. |
| **i18n** | **`react-i18next` (`mr`, `hi`, `en`)** | Shared translation JSON dictionaries in `packages/i18n`. Default language: `mr`. |
| **Backend (`apps/api`)** | **Fastify v5 + TypeScript + `@fastify/websocket` + `@fastify/cors`** | Low-latency REST + real-time 1-on-1 WebSocket chat hub (`chatHub`) with ping/pong heartbeat and lazy user sync. |
| **Database & ORM** | **PostgreSQL 16 (`pg_trgm`, `pgcrypto`) + Drizzle ORM** | Multi-catalog schema (`catalogs` + `catalog_entries`) with GIN trigram indexes on candidate and family names. |
| **Auth** | **Clerk Core 3 (`@clerk/react` + `@clerk/backend`) — Google OAuth** | Direct one-click Google OAuth (`signIn.sso` + `/sso-callback`, free in dev & production, zero phone SMS costs). |
| **Voice / STT** | **Web Speech API (`mr-IN` / `hi-IN` / `en-IN`) behind adapter** | Pluggable `SpeechRecognitionProvider` (`apps/web/src/lib/speech.ts`) with transcript cleanup for spoken Marathi names and serial numbers (`अ.क्र. १०१` → `101`). |
| **Contact Privacy** | **Community Directory Mode + opt-in privacy toggle** | Book records visible by default (`hide_contact_until_match = false`). Candidates can toggle privacy in **My Profile**; API reveals masked numbers only to owner, admin, or mutually matched users. |
| **Media Storage** | **Pluggable `StorageAdapter`** | Local disk (`apps/api/uploads/`) in dev; zero-dependency **Cloudflare R2** (AWS SigV4 over `fetch`) automatically enabled when `R2_*` env vars are set. |
| **Mobile App (`apps/mobile`, next)** | **React Native (Expo)** | Built after deploying Web + API so real phones test against live HTTPS/WSS. |

---

## 3. Monorepo Structure

```text
soyarik/
├── apps/
│   ├── web/                  # Vite + React 19 + TS web app
│   │   ├── public/           # SVG favicon
│   │   └── src/
│   │       ├── components/   # AuthControl, GoogleSignInButton, LanguageSwitcher, VoiceSearchButton
│   │       ├── features/     # deck, search, shortlist, preferences, profile, chat, admin
│   │       └── lib/          # api, i18n, speech, localStore, useCurrentUser, useMatchState, useDebounce
│   ├── api/                  # Fastify v5 backend (REST + WebSocket)
│   │   ├── Dockerfile        # Production container for Render / Koyeb
│   │   └── src/
│   │       ├── plugins/      # env, db, auth (Clerk), storage (local / R2)
│   │       └── modules/      # health, auth, candidates, me, claims, profiles, chat
│   └── mobile/               # (Next phase) React Native Expo app
├── packages/
│   ├── contracts/            # Shared Zod schemas & DTOs
│   ├── db/                   # Drizzle schema, SQL extensions/indexes, dependency-free XLSX seeder, set-admin CLI
│   ├── domain/               # Pure TS: Marathi transliteration, phonetic keys, parsers, scoring + unit tests
│   ├── i18n/                 # Shared mr / hi / en JSON dictionaries
│   └── tsconfig/             # Shared TypeScript configs
├── data/                     # (gitignored) Source Excel files
├── docker-compose.yml        # Local PostgreSQL 16 (pg_trgm + pgcrypto)
├── ARCHITECTURE.md
├── DB_SCHEMA.md
└── DEPLOYMENT.md
```

---

## 4. Key Domain Behaviors

- **Multi-Catalog Support:** `sr_no` and `page_no` live strictly inside `catalog_entries` so the same candidate can appear across multiple melawa catalogs (`Amravati 26-27`, future `Shegaon`, `Pune`).
- **Search Priority:** Numeric `q` (including Devanagari digits `१०१`) searches **`sr_no` only** (never phone numbers). Text `q` ranks **candidate name** first (`candidates[]`) and returns **father / mother / maternal family** hits in a secondary section (`familyMatches[]`).
- **Transliteration & Phonetics:** `packages/domain/src/transliterate.ts` handles Marathi compound-suffix schwa deletion (`कळसकर` → `kalaskar`, `देशमुख` → `deshmukh`), nukta, chandrabindu, and ignores sentence-ending Devanagari danda (`।`/`॥`) for clean voice search matching.
- **Chat & Mutual Matching:** Mutual likes in Discover automatically create `matches` + `conversations` and show `MatchModal`. Chat works for all claimed/self-created profiles; unclaimed book profiles show contact numbers and prompt users to call directly.
- **Admin Approval Queue:** New self-submitted profiles (`source: 'self'`) and claim requests (`profile_claims`) require manual admin approval (with atomic transactions and `audit_logs`).

---

## 5. Free-Tier Deployment Stack

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for step-by-step instructions.

| Component | Target |
|---|---|
| Web (`apps/web`) | **Cloudflare Pages** or **Vercel** |
| API (`apps/api`) | **Render** or **Koyeb** (Docker) |
| Database | **Neon** or **Supabase** (PostgreSQL 16 + `pg_trgm`) |
| Auth | **Clerk** (Google OAuth) |
| Photos | **Cloudflare R2** (10GB free, zero egress) |
