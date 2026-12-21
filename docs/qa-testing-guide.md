# Maihar Nagar Palika Seva — QA Testing & Verification Guide

**Document Purpose:** End-to-end test execution guide, environment setup, test credentials, and functional checklist for the QA team.  
**Application Scope:** Unified Responsive Web App (Mobile & Desktop) + Node.js/Express REST API + PostgreSQL 16 (including `media_files` binary image storage) + OpenStreetMap/Nominatim maps.

---

## 1. Complete Step-by-Step Setup for Dev & QA

### 1.1 Prerequisites
Install the following tools before starting:
- **Node.js** `v20+` (includes `npm`)
- **PostgreSQL 16** (required only for Full-Stack Live Mode; skip if running Frontend-only Offline Mode)
- **Git**

---

### 1.2 Option A — Full-Stack Live Mode (Frontend + Backend API + PostgreSQL) — Recommended for QA

#### Step 1: Clone Repository
```bash
git clone <your-repo-url>
cd complaint-management-system-maihar
```

#### Step 2: Create PostgreSQL Database
Open PostgreSQL (`psql` or pgAdmin) and create a database:
```sql
CREATE DATABASE maihar_nagar_palika;
```

#### Step 3: Configure & Start the Backend (`server/`)
```bash
cd server
npm install
```
Create `server/.env` (copy from `server/.env.example`):
```bash
# macOS / Linux
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```
Edit `server/.env` with your PostgreSQL credentials and enable QA OTP bypass:
```env
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000,http://localhost:5173

DATABASE_URL=postgresql://postgres:YOUR_DB_PASSWORD@localhost:5432/maihar_nagar_palika
PG_SSL=false

JWT_ACCESS_SECRET=qa-dev-access-secret-change-for-prod-32chars
JWT_REFRESH_SECRET=qa-dev-refresh-secret-change-for-prod-32chars

SMS_PROVIDER=mock
BYPASS_OTP=true
BYPASS_OTP_CODE=123456
```
Initialize database tables (`docs/database-schema.sql`, `media_files`, wards, categories, and bootstrap admin `EMP-ADM-01`) and start the API:
```bash
npm run typecheck
npm run db:init
npm run dev
```
Verify the backend is healthy by opening `http://localhost:4000/health` in a browser or terminal — expected response:
```json
{
  "ok": true,
  "service": "maihar-nagar-palika-api",
  "database": "connected",
  "mediaStorage": "postgresql"
}
```

#### Step 4: Configure & Start the Frontend (Root Folder)
Open a **second terminal** in the repository root (`complaint-management-system-maihar/`):
```bash
npm install
```
Create `.env.local` in the root directory:
```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```
Edit `.env.local`:
```env
VITE_APP_FLAVOR=all
VITE_API_BASE_URL=http://localhost:4000/v1
VITE_OSM_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
VITE_NOMINATIM_URL=https://nominatim.openstreetmap.org
VITE_BYPASS_OTP=true
VITE_BYPASS_OTP_CODE=123456
```
Start the frontend dev server:
```bash
npm run dev
```
Open:
- **Citizen Portal:** `http://localhost:3000`
- **Officer / Admin Portal:** `http://localhost:3000/?portal=officer`

#### Step 5 (Alternative): Start Both Frontend & Backend Together with PM2
Instead of running two separate terminals, you can launch and manage both `maihar-api` and `maihar-web` together via PM2 (`ecosystem.config.cjs`):
```bash
# After configuring server/.env and root .env.local + running npm install & npm run db:init:
npm run pm2:start        # Starts both maihar-api (port 4000) & maihar-web (port 3000)
npm run pm2:status       # Check process status
npm run pm2:logs         # Tail combined frontend + backend logs
npm run pm2:restart      # Restart both services
npm run pm2:stop         # Stop both services
```
- For production builds (`npm run build` at root and `npm run build` in `server/`), run `npm run pm2:start:prod`.

---

### 1.3 Option B — Frontend-Only Offline QA Mode (No Database / No Backend Needed)
Use this mode if QA only wants to test UI flows locally using browser `localStorage` and seeded records:
1. In the repository root, run:
   ```bash
   npm install
   ```
2. Create `.env.local` and keep `VITE_API_BASE_URL` empty while enabling OTP bypass:
   ```env
   VITE_APP_FLAVOR=all
   VITE_API_BASE_URL=
   VITE_BYPASS_OTP=true
   VITE_BYPASS_OTP_CODE=123456
   ```
3. Start the app:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` (or `http://localhost:3000/?portal=officer`).

---

### 1.4 Deploying to a QA / Staging Server (Without Production Lockout)
- On the backend QA server, set `NODE_ENV=staging` (or `NODE_ENV=qa`) with `BYPASS_OTP=true` and `CORS_ORIGIN=https://<your-qa-frontend-domain>`.
- On the frontend QA build, run:
  ```bash
  # Set VITE_API_BASE_URL=https://<your-qa-api-domain>/v1 and VITE_BYPASS_OTP=true in .env.production or CI env
  npm run build
  ```
- > **Production Safety Guard:** On the backend, `BYPASS_OTP` is automatically disabled whenever `NODE_ENV=production`. For final live production release, always set `NODE_ENV=production`, `BYPASS_OTP=false`, `VITE_BYPASS_OTP=false`, strong JWT secrets, `PG_SSL=true` (for AWS RDS), and your live TRAI DLT `SMS_PROVIDER` (`msg91` or `fast2sms`).

### 1.5 How OTP Bypass Works During Testing
- **When `VITE_BYPASS_OTP=true`:** The Citizen Login / Register form displays `"QA / Dev Mode: OTP bypass enabled via VITE_BYPASS_OTP"` and logs in or registers immediately on submit without an SMS OTP step.
- **When `VITE_BYPASS_OTP=false` & Backend `BYPASS_OTP=true`:** Clicking **Send OTP** skips rate limits/SMS delivery and returns `devOtp: "123456"` in the toast; entering `123456` verifies immediately, while any other code fails validation so negative OTP tests still work.

---

## 2. Test Credentials & Accounts

### 2.1 Live PostgreSQL Mode (`npm run db:init`)
- **Bootstrap Municipal Admin:**
  - **Employee ID / Mobile:** `EMP-ADM-01` (or `9800000099`)
  - **PIN / Password:** `1234`
  - **Portal Access:** Officer Portal (`?portal=officer` or Citizen Login → *Officer / Employee Login*)
  - **Note:** After signing in as `EMP-ADM-01`, create test Department Officers, Field Staff, CMO, and Mayor accounts under **Admin → Employees**, or test citizen sign-up using any valid 10-digit Indian mobile number (`6000000000`–`9999999999`).

### 2.2 Offline / Seeded Browser Mode (`VITE_API_BASE_URL` unset)
All seeded employees use **PIN: `1234`**:

| Role | Employee Code | Mobile | Department Scope | Purpose |
|---|---|---|---|---|
| **Admin (IT)** | `EMP-ADM-01` | `9900000099` | All | Manage employees, works, news, notices, temple feed, bookings, app issues |
| **CMO** | `EMP-CMO-01` | `9900000020` | All | City-wide complaints, SLA escalation review, directives |
| **Mayor** | `EMP-MYR-01` | `9900000030` | All | City-wide monitoring, directives, civic overview |
| **Dept Officer (Sanitation)** | `EMP-DO-SAN` | `9900000011` | `sanitation` | View & assign sanitation complaints only |
| **Dept Officer (Water)** | `EMP-DO-WAT` | `9900000012` | `water` | View & assign water pipeline complaints only |
| **Dept Officer (Streetlight)** | `EMP-DO-ELC` | `9900000013` | `streetlight` | View & assign streetlight complaints only |
| **Dept Officer (Roads)** | `EMP-DO-PWD` | `9900000014` | `roads` | View & assign road repair complaints only |
| **Dept Officer (Drainage)** | `EMP-DO-DRN` | `9900000015` | `drainage` | View & assign drainage complaints only |
| **Dept Officer (Cattle)** | `EMP-DO-CAT` | `9900000016` | `cattle` | View & assign stray/injured/dead animal complaints only |
| **Dept Officer (Other)** | `EMP-DO-GEN` | `9900000017` | `other` | View & assign general complaints only |
| **Field Staff (Sanitation)** | `EMP-FS-SAN1` | `9900000001` | `sanitation` | Assigned sanitation complaints only |
| **Field Staff (Water)** | `EMP-FS-WAT1` | `9900000002` | `water` | Assigned water complaints only |
| **Field Staff (Streetlight)** | `EMP-FS-ELC1` | `9900000003` | `streetlight` | Assigned streetlight complaints only |
| **Field Staff (Roads)** | `EMP-FS-PWD1` | `9900000004` | `roads` | Assigned road complaints only |
| **Field Staff (Drainage)** | `EMP-FS-DRN1` | `9900000005` | `drainage` | Assigned drainage complaints only |
| **Field Staff (Cattle)** | `EMP-FS-CAT1` | `9900000106` | `cattle` | Assigned cattle complaints only |
| **Field Staff (Other)** | `EMP-FS-GEN1` | `9900000107` | `other` | Assigned other complaints only |

**Seeded Citizens (Offline Mode):** `9800000001` (Ward 4), `9800000002` (Ward 1), `9800000003` (Ward 3), `9800000004` (Ward 6).

---

## 3. Functional Test Cases Checklist

### Module A: Public Landing & Pre-Login Access (`FrontPageView`)
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **PUB-01** | Public dashboard services visibility | Open app logged out; inspect **Maihar Municipal Services** grid and carousel. | All service icons (including specific issue categories, Water Tanker, JCB, Tax, Temple, Helplines, Works, News) and the image carousel are visible before login; **no SLA timings** are shown on service cards; **no Quick Demo Login** or **Install App** buttons exist. |
| **PUB-02** | Public screens accessible without login | Click **Municipal Works (13 Works)**, **Municipal News Updates**, **Temple Info**, **Helplines**, **City Info**, and **Nearby Places**. | Pages open directly without forcing login; 13 Maihar works display their authentic work details and PDF-sourced photos. |
| **PUB-03** | Protected action gate | While logged out, click any complaint category icon, **Track Complaint**, **Water Tanker**, or **JCB Booking**. | Toast message prompts citizen login and navigates to the Citizen Login screen. |
| **PUB-04** | Bilingual & Theme Switch | Toggle **हिन्दी / EN** and Light/Dark mode. | All labels, headings, and navigation items switch cleanly with no broken layout or clipped text. |

### Module B: Citizen Auth, Profile & Account Deletion (`OnboardingView`, `ProfileView`)
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **AUTH-01** | New citizen registration (OTP bypass) | Switch to **Sign Up**, enter unused 10-digit mobile (`[6-9]...`), Name, Ward → Submit. | With `VITE_BYPASS_OTP=true`, citizen is created/authenticated immediately without SMS OTP prompt and lands on Citizen Home. |
| **AUTH-02** | Citizen login (OTP bypass + negative check) | Sign out → Login with unregistered mobile; then login with registered mobile. | Unregistered mobile returns error (`Citizen not registered`). Registered mobile logs in directly when bypass is active. |
| **AUTH-03** | Normal OTP verification fallback | Set `VITE_BYPASS_OTP=false` (with backend `BYPASS_OTP=true`). Enter registered mobile → Send OTP → Enter wrong OTP (`000000`) → Enter `123456`. | Toast displays bypass code (`123456`); wrong OTP shows error; `123456` succeeds and issues JWT tokens. |
| **AUTH-04** | Profile ward update & legal pages | Open **Profile**, change Ward, open About/FAQ/Terms/Privacy pages. | Ward change persists across reloads (`PATCH /v1/auth/citizen/me` in live mode). Legal pages render properly. |
| **AUTH-05** | Delete My Account | Open **Profile** → click **Delete My Account** → cancel once → click again and confirm. | Confirmation dialog opens cleanly; confirming removes user session (`DELETE /v1/auth/citizen/me` in live mode), clears local user records, and returns to landing page. Re-login with deleted mobile is rejected. |

### Module C: Complaint Registration, Camera-Only & Privacy Scoping (`ReportFlow`, `ComplaintList`, `ComplaintDetail`)
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **CMP-01** | Category icon direct entry | From Home or All Services, tap a problem icon (e.g., *Handpump repair*, *Drinking water pipeline repair*, *Stray/injured/dead animal*). | Opens Report flow pre-selected to that category (no extra category dropdown selection needed). |
| **CMP-02** | Live camera-only capture | Proceed to photo step in **Report Issue**. | Only **live camera capture** is permitted (`capture="environment"` / live camera stream); no gallery file-upload option is present. |
| **CMP-03** | GPS + OpenStreetMap + Reverse Geocode | Capture/refresh GPS coordinates on **Report Issue**. | Free OpenStreetMap tiles load in `MaiharMap`; reverse geocode resolves Maihar landmark/ward; **no SLA badges** appear on services/home. |
| **CMP-04** | Strict Citizen Privacy Scoping | Login as Citizen A (`9800000001`), register complaint. Sign out, login as Citizen B (`9800000002`), open **My Complaints**. | Citizen A sees ONLY Citizen A's complaints. Citizen B sees ONLY Citizen B's complaints (never Citizen A's). |
| **CMP-05** | Citizen Dashboard UX | After Citizen login, check top bar and Home dashboard. | Carousel is visible on Home dashboard; top bar does **not** show a redundant "Report Issue" button after login. |
| **CMP-06** | Resolution Rating & Reopen | Wait until complaint is `Resolved` by Field Staff → Citizen opens detail → test **Reopen** with reason; resolve again → submit **1–5★ Rating**. | Reopen changes status to `Reopened` and notifies officer; Rating changes status to `Closed` and records stars + comment. |

### Module D: Water Tanker & JCB Bookings
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **BKG-01** | Water Tanker Booking | Open **Water Tanker** service → pick GPS location on map, Ward, Date, Slot, Capacity, Purpose → Submit. | Confirmation shows booking reference (`WT-...`), status `Approved`, and appears in citizen's own Tanker history (privacy-scoped). |
| **BKG-02** | JCB Booking | Open **JCB Booking** service → pick GPS location on map, Ward, Work Type, Shift, Duration, Date → Submit. | Confirmation shows booking reference (`JCB-...`) and appears only under the booking citizen's history. |

### Module E: Civic Services & External Portals
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **SVC-01** | Garbage Van Tracking removed from Services | Inspect **Maihar Municipal Services** on Landing, Home, and **All Services**. | **Garbage Van Tracking** tile is NOT present in Services grids as requested. |
| **SVC-02** | Official MP e-Nagarpalika Redirects | Click **Pay Tax** (Home / Services / Side menu) and **City Info → Certificates** portal button. | Opens `https://enagarpalika.mp.gov.in/login` in a **new tab** (`noopener,noreferrer`) without losing current app state; no fake local property IDs (`MHR-P-1001`) or simulated card/UPI checkouts remain. |
| **SVC-03** | App Related Issue Routing | Open **Services → Report App Issue** → submit bug/feedback. | Complaint category is `app_issue` and auto-assigns directly to `EMP-ADM-01`. |

### Module F: Officer, Leadership & Admin Portals (`OfficerApp`)
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **OFF-01** | Officer login validation | Open Officer portal (`?portal=officer`); test invalid PIN vs valid credentials (`EMP-DO-SAN` / `1234`). | Invalid credentials show error; **no Quick Demo Login** shortcuts appear; valid login displays role badge and name strip. |
| **OFF-02** | Strict Department Isolation (Dept Officer) | Login as `EMP-DO-SAN` (`sanitation`). | Dashboard shows ONLY `sanitation` complaints; assignment dropdown lists ONLY active `sanitation` field staff (`EMP-FS-SAN1`, `EMP-FS-SAN2`). Assigning cross-department staff is blocked. |
| **OFF-03** | Strict Assignment Scoping (Field Staff) | Login as `EMP-FS-SAN1`. | Sees ONLY complaints assigned to `EMP-FS-SAN1`. Can mark **Start Work** (`In progress`) and **Resolve** (`Resolved` + camera after-photo + remark). |
| **OFF-04** | CMO & Mayor Dashboard | Login as `EMP-CMO-01` and `EMP-MYR-01`. | Views all departments, SLA escalations, filters, and can post directives (`addOfficerDirective`). Verify **"Municipal Activity Summary (Sample)"** is **absent**. |
| **OFF-05** | Admin CMS (Works, News, Employees, Bookings) | Login as `EMP-ADM-01`. Add/Edit/Delete a **Municipal Work** (with photo), a **City News** item (with photo), a **Notice**, and an **Employee**; update **Temple Live Feed** and **Tanker/JCB** booking status. | All changes reflect immediately in the Citizen portal and persist across reloads in PostgreSQL. |

### Module G: PostgreSQL Media Storage & API Checks (Live Mode Only)
| ID | Test Scenario | Verification Steps | Expected Result |
|---|---|---|---|
| **DB-01** | API health check | `GET http://localhost:4000/health` | Returns `200 OK` with `"database": "connected"` and `"mediaStorage": "postgresql"`. |
| **DB-02** | Complaint/Work/News photo stored in PostgreSQL | Submit a complaint photo or Admin Work photo → inspect Network tab & `GET /v1/media/<id>`. | `POST /v1/media/upload` returns `201` with `/v1/media/<uuid>`; image renders cleanly in browser from `/v1/media/<uuid>`; row exists in `media_files` table in PostgreSQL; no AWS S3 calls occur. |
| **DB-03** | Unauthorized / Role boundary API check | Try calling `/v1/officer/admin/employees` with a Citizen JWT or Field Staff JWT. | Server rejects with HTTP `403 Forbidden`. |

### Module H: Responsive Web & Offline Resilience
| ID | Test Scenario | Steps | Expected Result |
|---|---|---|---|
| **UI-01** | Mobile & Desktop Responsive Layout | Test at `375x812` (Mobile), `768x1024` (Tablet), and `1366x768` (Desktop). | Mobile shows bottom navigation bar (`BottomNav`); Desktop (`lg+`) shows left navigation rail (`CitizenDesktopSidebar`); modals, maps, and tables have zero horizontal overflow. |
| **UI-02** | Network Loss Indicator | Disable network in browser DevTools (`Offline`). | `OfflineIndicator` banner appears automatically and clears when network reconnects. |

---

## 4. Defect Reporting Template for QA
When logging a bug, include:
1. **Test Case ID** (e.g. `CMP-02`) & **Environment** (Offline Mode vs Live API, Browser/Device width)
2. **Role / Mobile / Emp Code used**
3. **Steps to Reproduce**
4. **Actual vs Expected Result**
5. **Screenshot / Browser Console & Network Response** (especially `/v1/...` status codes in Live Mode)
