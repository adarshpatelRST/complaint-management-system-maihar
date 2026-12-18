# Production Launch & Account Setup Guide (AWS + PostgreSQL + SMS + Maps + Android/iOS)

Since you do not have cloud, SMS, or app store accounts yet, follow this exact checklist in order.

---

## 1. Domain & Email Setup (Do This First)
1. Register an official domain (e.g., `maiharnagarpalika.in` or `.org.in` / `.com` via **Route 53**, **GoDaddy**, or **NIC `.gov.in`** if applying through MP Govt/NIC).
2. Create an official admin email (e.g., `it@maiharnagarpalika.in`) — **avoid personal Gmail** for Google Play, Apple Developer, DLT, and AWS root accounts so ownership stays with the municipality.

---

## 2. AWS Cloud Account & Infrastructure (Estimated ₹2,500–₹5,500/month initially)
1. **Create AWS Account**: Go to [aws.amazon.com](https://aws.amazon.com) → Sign up with official email + business/municipal PAN + credit/debit card (₹2 verification charge).
2. **Select Region**: Always choose **Asia Pacific (Mumbai) — `ap-south-1`** for lowest latency in Madhya Pradesh and Indian data-residency compliance.
3. **Provision Core Services**:
   - **Database**: **Amazon RDS for PostgreSQL 16** (`db.t4g.micro` or `db.t4g.small`, private subnet, automated 7-day backups). Run `docs/database-schema.sql` to initialize tables.
   - **Storage + CDN (Web & Photos)**:
     - **S3 Bucket 1 (`maihar-web-citizen`)** + **CloudFront** → Hosts responsive Citizen Web App (`app.maiharnagarpalika.in`).
     - **S3 Bucket 2 (`maihar-web-officer`)** + **CloudFront** → Hosts Officer/CMO/Admin Web Portal (`admin.maiharnagarpalika.in`).
     - **S3 Bucket 3 (`maihar-media-uploads`)** + **CloudFront** → Stores compressed live complaint photos & municipal work photos via presigned URLs.
   - **Backend API Server**: **AWS App Runner** or **ECS Fargate** (Node.js + Express/Fastify) at `api.maiharnagarpalika.in`.
   - **HTTPS SSL**: **AWS Certificate Manager (ACM)** (free SSL certificates for CloudFront & Load Balancers).

---

## 3. Low-Cost SMS OTP Setup (Mandatory TRAI DLT in India)
In India, transactional OTP SMS cannot be sent without **TRAI DLT Registration**:
1. **Step A — Register Principal Entity on DLT** (e.g. **Jio TrueConnect**, **Airtel IQ DLT**, or **VilPower**):
   - Submit organization PAN/GST/municipal authorization letter. Fee: ~₹5,900 one-time.
   - Register a 6-character **Sender ID / Header** (e.g., `MHRNPL` or `MAIHAR`).
   - Register **OTP SMS Template** (e.g., `Your OTP for Maihar Nagar Palika Seva is {#var#}. Valid for 5 minutes.`).
2. **Step B — Low-Cost SMS Gateway**:
   - Sign up on **MSG91**, **Fast2SMS (DLT API)**, or **TextLocal India**.
   - Link your DLT Entity ID + Template ID. Cost is typically **₹0.15 – ₹0.25 per SMS**.
   - Put the gateway API key into AWS Secrets Manager for `/auth/citizen/otp/send`.

---

## 4. Free Maps & Geocoding SDK
- **Map Display**: Use **Leaflet (`leaflet` + `react-leaflet`)** with free **OpenStreetMap tiles** (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) — ₹0 license cost, no Google billing card required.
- **Reverse Geocoding (GPS → Ward/Address)**: Route requests through our AWS backend (`GET /v1/public/geocode/reverse`) with a 24-hour cache in PostgreSQL/Redis so Nominatim (`nominatim.openstreetmap.org`) rate limits (1 req/sec) are never hit during peak traffic.

---

## 5. Two Mobile Apps (Android & iOS via Capacitor)
We use **one shared React/Vite codebase** with build-time environment flags to produce two completely separate store apps:

| App | Env Flag | Android `applicationId` / iOS `bundleId` | Purpose |
|---|---|---|---|
| **Maihar Nagar Palika Seva** | `VITE_APP_FLAVOR=citizen` | `in.mp.maihar.citizen` | Public app for citizens (Complaints, Tanker/JCB, Works, News, Temple) |
| **Maihar Seva Officer** | `VITE_APP_FLAVOR=officer` | `in.mp.maihar.officer` | Internal app for Field Staff, Dept Officers, CMO, Mayor & Admin |

### Developer Accounts Needed
1. **Google Play Console** (`play.google.com/console`):
   - **Cost**: \$25 USD one-time.
   - **Account Type**: Choose **Organization** (requires D-U-N-S number — free to obtain for registered entities/municipalities) or **Personal** if testing first (note: personal accounts require 12 testers opted-in for 14 days before production release).
2. **Apple Developer Program** (`developer.apple.com`):
   - **Cost**: \$99 USD / year.
   - **Requirements**: Apple ID with 2FA enabled + Mac or cloud CI (**Codemagic** / **GitHub Actions macOS runner**) to compile and upload `.ipa` builds to App Store Connect.
3. **Firebase (Free Tier — Spark Plan)**:
   - Create one Firebase project (`maihar-seva-prod`) with 2 Android + 2 iOS app entries solely for **FCM / APNs Push Notifications** (`@capacitor/push-notifications`).

---

## 6. Recommended Build Sequence
1. **Completed in Phase 1**: Responsive Mobile + Desktop UI, safe-area support, dual flavor flag (`VITE_APP_FLAVOR`), and PostgreSQL/API contracts.
2. **Phase 2 (Next)**: Build the Node.js + PostgreSQL API server locally + deploy to AWS RDS & App Runner; swap [MaiharMap.tsx](file:///c:/Users/adars/Downloads/mcs/complaint-management-system-maihar/src/components/MaiharMap.tsx) from SVG to Leaflet + OpenStreetMap; connect `AppContext.tsx` to live APIs + S3 photo uploads.
3. **Phase 3**: Initialize Capacitor (`android/` and `ios/`), wire `@capacitor/camera` (camera-only), `@capacitor/geolocation`, and `@capacitor/push-notifications`, then generate `.aab` and `.ipa` store builds.
