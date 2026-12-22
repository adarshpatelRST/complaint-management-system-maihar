# Maihar Nagar Palika Seva — Complaint & Municipal Services Portal

A bilingual (**Hindi / English**) civic grievance redressal and municipal services platform for **Maihar Nagar Palika, Madhya Pradesh**, covering both responsive Web and dedicated **Citizen** & **Officer** Android applications.

---

## Key Features

### Citizen Portal & App (`in.mp.maihar.citizen`)
- **OTP Signup + PIN Login:** Citizens verify their 10-digit mobile number with OTP during **Sign Up** while setting a **4-digit PIN**, and sign in thereafter using Mobile + 4-digit PIN (no OTP required on login).
- **Live Camera-Only Complaint Registration:** Captures live camera evidence at the complaint site (gallery uploads disabled for civic complaints), attaches GPS coordinates, and restricts complaint tracking strictly to the logged-in citizen's own submissions.
- **Water Tanker & JCB Bookings:** Dedicated booking flows with automatic GPS location selection and live booking status tracking.
- **Garbage Van Tracking & City Services:** Live route view for waste collection vehicles, Maihar municipal works showcase, city news updates, official notices, Maa Sharda temple feed, helplines, and nearby civic utilities (powered by OpenStreetMap & Nominatim).

### Officer / Admin / CMO / Mayor Portal & App (`in.mp.maihar.officer`)
- **Role-Based Dashboards:** Dedicated views for Field Staff, Department Officers, CMO, Mayor / Municipal President, and System Admin.
- **Complaint Lifecycle Management:** Assignment to field staff, officer directives, work-in-progress updates, photo-verified resolution, SLA & escalation tracking, and CSV export.
- **Municipal CMS & Fleet Management:** Admin tools to manage employees, Water Tanker & JCB bookings, municipal works (*नगरपालिका द्वारा किये गए कार्य*), city news updates (*नगर समाचार अपडेट*, including alerts), notices, helplines, and temple live feed.
- **PostgreSQL Binary Media Storage:** Photos and attachments are stored directly in PostgreSQL (`media_files` `BYTEA`) and hydrated cleanly via `pgmedia://` references.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, `vite-plugin-pwa`, Leaflet + OpenStreetMap
- **Mobile (Android):** Capacitor 9 (`@capacitor/core`, `@capacitor/camera`, `@capacitor/geolocation`, `@capacitor/app`, `@capacitor/browser`, `@capacitor/status-bar`, `@capacitor/splash-screen`) with `CapacitorHttp` enabled and dual Gradle flavors (`citizen`, `officer`)
- **Backend Options:**
  1. **AWS Amplify Gen 3 PostgREST RPC Mode** (used by Amplify Web & Android APKs via `/rest/rpc/*` defined in [`docs/amplify-rpc-schema.sql`](docs/amplify-rpc-schema.sql))
  2. **Node.js + Express + PostgreSQL API** in [`server/`](server/)
- **Database:** PostgreSQL 16+

---

## Prerequisites

- **Node.js:** `>= 24.0.0` (required by `@capacitor/cli` v9)
- **PostgreSQL:** `16+` (AWS RDS / Amplify Postgres or local Postgres)
- **Android Builds (optional locally):** Java 21 + Android SDK (automated via GitHub Actions)

---

## Environment Configuration

Copy [`.env.example`](.env.example) to `.env.local` (for local Express development) or configure `.env.qa` / `.env.prod` (all `.env*` files except `.env.example` are gitignored):

```env
# "all" (web portal with switcher), "citizen", or "officer"
VITE_APP_FLAVOR=all

# Express API mode (e.g. http://localhost:4000/v1) OR Amplify backend URL (https://<id>.backend.amplify.app)
VITE_API_BASE_URL=
VITE_AMPLIFY_API_KEY=

# Free OpenStreetMap & Nominatim endpoints
VITE_OSM_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_NOMINATIM_URL=https://nominatim.openstreetmap.org

# QA / Dev only (must be false in production)
VITE_BYPASS_OTP=false
VITE_BYPASS_OTP_CODE=123456
```

---

## Local Development

### 1. Install Dependencies
```bash
npm install
npm --prefix server install
```

### 2. Initialize PostgreSQL
Apply the core schema first, then the Amplify RPC/security layer if connecting directly to Amplify PostgREST:
```bash
psql "$DATABASE_URL" -f docs/database-schema.sql
psql "$DATABASE_URL" -f docs/amplify-rpc-schema.sql
```

### 3. Run Frontend & Backend
```bash
# Frontend dev server (port 3000)
npm run dev

# Type checks & builds
npm run lint                  # tsc --noEmit
npm run build                 # Production Vite + PWA bundle
npm --prefix server run build # Express TypeScript build
```

### Run Both via PM2
```bash
npm run pm2:start       # Development (maihar-api + maihar-web)
npm run pm2:start:prod  # Production mode
npm run pm2:status
npm run pm2:logs
npm run pm2:stop
```

---

## Android APKs (Citizen & Officer)

Two separate Android applications are built from the same codebase using Capacitor + Gradle product flavors:
- **Citizen App (`citizen` flavor):** `in.mp.maihar.citizen` (*Maihar Nagar Palika Seva*)
- **Officer App (`officer` flavor):** `in.mp.maihar.officer` (*Maihar Seva Officer*)

### Prepare Web Assets & Sync Capacitor Locally
```bash
npm run android:prepare:citizen:qa
npm run android:prepare:officer:qa
# Or for production:
npm run android:prepare:citizen:prod
npm run android:prepare:officer:prod
```

### Automated GitHub Actions APK Builds
The workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) builds Debug APKs automatically on pushes to `qa` or manually via **Actions → Build Android Apps (Citizen & Officer) → Run workflow** (choosing `target_env`: `qa` or `prod`, and `flavor`: `both`, `citizen`, or `officer`).

Required GitHub Repository Secrets (**Settings → Secrets and variables → Actions**):
- `QA_AMPLIFY_API_KEY`
- `PROD_AMPLIFY_API_KEY`

> **Note when reinstalling QA Debug APKs:** Because CI runners generate an ephemeral debug keystore on each run, uninstall any earlier QA Debug APK from the device before installing a newly downloaded one.

---

## Branch & Deployment Workflow

- **`dev`**: Active development and verification. Always commit and push here first.
- **`qa`**: QA / Preview deployment branch (fast-forwarded from `dev` after verification). Triggers AWS Amplify QA preview and the GitHub Actions QA APK build.
- **`main`**: Production branch (promoted from verified `qa`). Triggers AWS Amplify Production deployment.

---

## Project Documentation

- [`docs/api-specification.md`](docs/api-specification.md) — REST & RPC API contracts
- [`docs/database-schema.sql`](docs/database-schema.sql) — Core PostgreSQL tables, indexes & constraints
- [`docs/amplify-rpc-schema.sql`](docs/amplify-rpc-schema.sql) — AWS Amplify PostgREST `SECURITY DEFINER` RPCs, sessions & grants
- [`docs/android-build-guide.md`](docs/android-build-guide.md) — Android build & Capacitor setup guide
- [`docs/aws-and-store-setup-guide.md`](docs/aws-and-store-setup-guide.md) — AWS Amplify & Play Store / App Store checklist
- [`docs/qa-testing-guide.md`](docs/qa-testing-guide.md) — QA testing scenarios & OTP bypass configuration
