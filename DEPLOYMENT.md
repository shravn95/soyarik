# Soyarik (`सोयरिक`) — Free-Tier Deployment Guide

Deploy **Postgres → API → Web** first so the upcoming **React Native (Expo)** app (`apps/mobile`) can connect straight to a live HTTPS/WSS backend.

---

## 1. Database — Neon or Supabase (Free Tier)

1. Create a PostgreSQL 16 project on [Neon](https://neon.tech) or [Supabase](https://supabase.com).
2. Enable extensions in SQL Editor:
   ```sql
   CREATE EXTENSION IF NOT EXISTS pgcrypto;
   CREATE EXTENSION IF NOT EXISTS pg_trgm;
   ```
3. Push schema, indexes, and seed data from your local machine using the prod `DATABASE_URL`:
   ```bash
   DATABASE_URL="<prod-url>" pnpm --filter @soyarik/db db:push --force
   DATABASE_URL="<prod-url>" pnpm --filter @soyarik/db db:indexes
   DATABASE_URL="<prod-url>" pnpm --filter @soyarik/db db:seed
   ```
4. Promote your admin account:
   ```bash
   DATABASE_URL="<prod-url>" pnpm --filter @soyarik/db db:set-admin -- --clerk-id=<your-clerk-user-id>
   ```

---

## 2. Photo Storage — Cloudinary (Free Tier, No Card Required)

1. Sign up at [cloudinary.com](https://cloudinary.com) (free plan, zero card required).
2. From the **Dashboard**, copy:
   - **Cloud Name** (`CLOUDINARY_CLOUD_NAME`)
   - **API Key** (`CLOUDINARY_API_KEY`)
   - **API Secret** (`CLOUDINARY_API_SECRET`)
3. Add those 3 variables (plus optional `CLOUDINARY_FOLDER=soyarik`) to the API host's env vars.
   - Photos are automatically served over Cloudinary's CDN with `f_auto,q_auto` (WebP/AVIF compression).
   - Cloudflare R2 is also still supported if you ever set `R2_*` vars instead.

---

## 3. Backend API — Render or Koyeb (Free Tier)

- **Build method:** Docker using [`apps/api/Dockerfile`](apps/api/Dockerfile) (repo root as build context).
- **Port:** `3001`
- **Health check path:** `/health`
- **Required env vars:**
  - `NODE_ENV=production`
  - `DATABASE_URL=<neon-or-supabase-url>`
  - `CLERK_SECRET_KEY=<sk_live_...>`
  - `CORS_ORIGIN=https://<your-web-domain>`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` *(from step 2)*

> Verify after deploy: `GET https://<api-host>/health/db` returns `200` with `["pg_trgm","pgcrypto"]`.

---

## 4. Web App — Cloudflare Pages or Vercel (Free Tier)

- **Root directory:** repo root (Turborepo workspace)
- **Build command:** `pnpm --filter @soyarik/web build`
- **Output directory:** `apps/web/dist`
- **SPA rewrites:** Route all unknown paths (especially `/sso-callback`) to `/index.html`.
- **API & WebSocket routing:** Point `/api` and `/api/ws` (or set up a reverse proxy / API base URL) to your deployed API host.
- **Env vars:**
  - `VITE_CLERK_PUBLISHABLE_KEY=<pk_live_...>`

---

## 5. Auth — Clerk Production (Free Google OAuth)

1. In [Google Cloud Console](https://console.cloud.google.com), create a free OAuth 2.0 Client ID (Web application) and copy the Client ID & Secret.
2. In Clerk Dashboard (Production instance):
   - **User & authentication → Phone:** keep all toggles **OFF**.
   - **SSO connections → Google:** enable with your Google Cloud Client ID & Secret.
   - Add your production domain to allowed origins / redirect URLs (including `https://<web-domain>/sso-callback`).

---

## 6. Next Phase — React Native Expo (`apps/mobile`)

Once Web + API are live over HTTPS/WSS, scaffold `apps/mobile` inside this monorepo reusing `@soyarik/contracts`, `@soyarik/domain`, and `@soyarik/i18n` directly against the live production API.
