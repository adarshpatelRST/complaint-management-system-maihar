# Android Apps Build & Cloud CI Guide (Citizen & Officer Apps)

This repository builds **two separate Android apps** from the shared React + Capacitor codebase, both connected to the same AWS Amplify backend & PostgreSQL database:

| App | Flavor | Application ID | Display Name |
|---|---|---|---|
| **Citizen App** | `citizen` | `in.mp.maihar.citizen` | Maihar Nagar Palika Seva |
| **Officer / Admin App** | `officer` | `in.mp.maihar.officer` | Maihar Seva Officer |

---

## 1. Automated Cloud APK Builds (GitHub Actions — No Android Studio Required)

Workflow file: [android-apk.yml](file:///c:/Users/adars/Downloads/mcs/complaint-management-system-maihar/.github/workflows/android-apk.yml)

### One-Time GitHub Repository Setup
In GitHub → **Settings → Secrets and variables → Actions**:

1. **Add Secrets (under *Secrets* tab):**
   - `QA_AMPLIFY_API_KEY`: Publishable `apikey` from your `qa-ei4c` Amplify backend.
   - `PROD_AMPLIFY_API_KEY`: Publishable `apikey` from your `main` Amplify backend.
2. **Optional Variables (under *Variables* tab):**
   - `QA_API_BASE_URL` (defaults to `https://qa-ei4c--complaint-management-system-maihar.backend.amplify.app`)
   - `PROD_API_BASE_URL` (defaults to `https://complaint-management-system-maihar.backend.amplify.app`)

### How to Download APKs
- Every push to the **`qa`** branch automatically builds both QA APKs.
- Or open **Actions → Build Android Apps (Citizen & Officer) → Run workflow**, choose `target_env` (`qa` or `prod`) and `flavor` (`both`, `citizen`, or `officer`).
- Download the artifacts from the finished workflow run:
  - `maihar-citizen-qa-apk` (`maihar-citizen-qa.apk`)
  - `maihar-officer-qa-apk` (`maihar-officer-qa.apk`)

---

## 2. Native Android Features Wired
- **Live Camera Only (`@capacitor/camera`):** Complaint registration & field resolution launch `CameraSource.Camera` directly (no gallery upload; `READ_MEDIA_IMAGES` permission is omitted).
- **Native GPS (`@capacitor/geolocation`):** High-accuracy GPS prompts & coordinate capture for complaints, Water Tanker, and JCB bookings.
- **Hardware Back Button (`@capacitor/app`):** Navigates back cleanly inside app views before exiting on root screens.
- **External Tax & Certificate Portal (`@capacitor/browser`):** Opens MP e-Nagarpalika in Android Chrome Custom Tabs without losing app session state.

---

## 3. Preparing Assets & Syncing Locally
- Build web + sync Android assets for a specific flavor:
  ```bash
  npm run android:prepare:citizen:qa
  npm run android:prepare:officer:qa
  ```
- For Play Store release builds (`.aab`), install Android Studio / JDK 21 or add release keystore secrets (`upload-keystore.jks`) to build `bundleCitizenRelease` and `bundleOfficerRelease`.
