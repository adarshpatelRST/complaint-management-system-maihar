# Maihar Nagar Palika Seva — Production REST API Specification (`v1`)

- **Base URL**: `https://api.maiharnagarpalika.in/v1` (AWS ECS Fargate / App Runner + Node.js Express/Fastify + PostgreSQL RDS)
- **Auth**: JWT Bearer Tokens (`accessToken` 15m + `refreshToken` 30d)
- **Two App Flavors**:
  1. **Citizen App & Citizen Web Portal** (`app_flavor=citizen`)
  2. **Officer / Admin / CMO App & Web Portal** (`app_flavor=officer`)

---

## 1. Authentication & Account Lifecycle

### Citizen Auth (SMS OTP via DLT Gateway)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/citizen/otp/send` | `{ mobile, purpose: "login" \| "register" }` → Sends 6-digit SMS OTP (rate-limited: 3 req / 10 min) |
| `POST` | `/auth/citizen/otp/verify` | `{ mobile, otp, name?, wardId? }` → Returns `{ accessToken, refreshToken, citizen }` |
| `POST` | `/auth/refresh` | `{ refreshToken }` → Issues new `accessToken` |
| `GET` | `/citizen/me` | Returns authenticated citizen profile |
| `PATCH` | `/citizen/me` | Update citizen `name` or `wardId` |
| `DELETE` | `/citizen/me` | Soft-delete citizen account (mandatory for Google Play & Apple App Store compliance) |

### Officer / Admin / CMO Auth
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/officer/login` | `{ identifier (empCode or mobile), password }` → Returns `{ accessToken, refreshToken, employee }` |
| `POST` | `/auth/officer/otp/reset` | Optional SMS OTP password reset for municipal employees |

---

## 2. Media & File Storage (PostgreSQL BYTEA)
Images and documents are stored directly inside PostgreSQL (`media_files` table):

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/media/upload` | Authenticated `{ folder, mimeType, fileName?, dataBase64 }` (max 5 MB) → Stores binary in `media_files` and returns `{ id, url: "/v1/media/:id", sizeBytes }` |
| `GET` | `/media/:id` | Streams image/file binary directly from PostgreSQL with `Content-Type` and immutable cache headers |

*Note*: Citizen complaint photos from mobile (`@capacitor/camera`) are captured live (`CameraSource.Camera`), compressed client-side (`max 1200px`), and stored directly inside PostgreSQL.

---

## 3. Public Endpoints (Guest & Authenticated)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/public/bootstrap` | Returns active `wards`, `categories`, `helplines`, `templeFeed`, `notices` |
| `GET` | `/public/works` | List of municipal development works (`?category=...`), ordered by `sort_order` |
| `GET` | `/public/news` | City news updates (`?category=...&breaking=true`) |
| `GET` | `/public/nearby` | Nearby facilities (`?type=hospital&lat=24.26&lng=80.75`) |
| `GET` | `/public/geocode/reverse` | Backend cached proxy to free **Nominatim OSM** (`?lat=...&lng=...`) respecting OSM 1 req/s rate limit |

---

## 4. Citizen Endpoints (`Role: citizen`)
**Strict Server-Side Scoping**: All queries automatically filter by `req.user.mobile` / `req.user.id`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/citizen/complaints` | Lists ONLY complaints filed by the authenticated citizen (`?status=...&q=...`) |
| `POST` | `/citizen/complaints` | Create complaint `{ categoryId, wardId, landmark, lat, lng, description?, beforePhotoUrl? }` |
| `GET` | `/citizen/complaints/:id` | Single complaint details (403 Forbidden if `complaint.citizen_mobile !== req.user.mobile`) |
| `POST` | `/citizen/complaints/:id/rate` | Submit 1–5 star rating + comment when `status === 'Resolved'` (transitions to `Closed`) |
| `POST` | `/citizen/complaints/:id/reopen` | Reopen resolved complaint with reason |
| `GET` | `/citizen/bookings/tanker` | Citizen's own water tanker requests |
| `POST` | `/citizen/bookings/tanker` | Request tanker `{ wardId, address, lat, lng, capacityLiters, purpose, preferredDate, preferredSlot }` |
| `GET` | `/citizen/bookings/jcb` | Citizen's own JCB booking requests |
| `POST` | `/citizen/bookings/jcb` | Request JCB `{ wardId, address, lat, lng, workType, durationHours, preferredDate, description? }` |
| `GET` | `/citizen/notifications` | Citizen notifications |
| `POST` | `/citizen/notifications/read-all` | Mark all read |
| `POST` | `/devices/register` | Register FCM (Android) / APNs (iOS) push token |

---

## 5. Officer / Field Staff / CMO / Mayor / Admin Endpoints
**Role-Based Access Control (RBAC) enforced on server**:

### Field Staff (`role: field_staff`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/officer/tasks` | Lists ONLY complaints where `assigned_to = req.user.id` |
| `POST` | `/officer/complaints/:id/start` | Transition `Assigned` / `Reopened` → `In progress` |
| `POST` | `/officer/complaints/:id/resolve` | Upload `afterPhotoUrl` + `remark` → Transition to `Resolved` + trigger Citizen Push/SMS |

### Department Officer (`role: dept_officer`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/officer/dept/complaints` | Lists ONLY complaints in officer's department (`water` includes `handpump`) |
| `POST` | `/officer/complaints/:id/assign` | Assign complaint to department field staff `{ staffId, note }` |

### CMO / Mayor (`role: cmo | mayor`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/officer/analytics/overview` | City-wide KPIs, SLA %, category breakdown, ward scorecard |
| `GET` | `/officer/complaints` | All city complaints (`?status=&category=&ward=&overdueOnly=`) |
| `GET` | `/officer/complaints/export` | Streaming CSV export for reporting |

### Admin (`role: admin`)
| Method | Endpoint | Description |
|---|---|---|
| `GET/POST/PATCH` | `/admin/employees` | Create, activate/deactivate, update employee roles & passwords |
| `POST/PATCH/DELETE` | `/admin/works` | Add, edit, delete municipal works ("नगरपालिका द्वारा किये गए कार्य") |
| `POST/PATCH/DELETE` | `/admin/news` | Publish, edit, delete city news ("नगर समाचार अपडेट") |
| `POST/PATCH/DELETE` | `/admin/notices` | Manage official notice board |
| `PATCH` | `/admin/temple-feed` | Update live temple crowd/ropeway/aarti feed |
| `GET/PATCH` | `/admin/bookings/tanker` & `/admin/bookings/jcb` | Approve, assign vehicle/driver, dispatch, and complete bookings |
