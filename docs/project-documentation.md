# PORTIFY
## Mobile Application Development Project Documentation

---

## 1. Project Overview and Existing Web Application

### Project Description

**PORTIFY** is a Student Portfolio and Event Attendance Management System developed for university use. It digitizes the process of tracking student achievements, managing campus events, and verifying participation through QR-based attendance scanning.

The system serves three types of users:
- **Students** — build a digital portfolio of certificates and track event attendance
- **Organizers** — create and manage events, scan QR attendance, export records
- **Administrators** — oversee the entire system, manage users, approve certificates, and monitor activity

### Existing Web Application

The web application was originally built using **PHP + MySQL (MariaDB)** hosted on InfinityFree, with a vanilla HTML/CSS/JavaScript frontend. It was subsequently migrated to **Supabase (PostgreSQL)** as the backend, with **Vercel** as the static hosting platform.

**Live Web Application:** https://portify-sable.vercel.app

### Core Web Features

| Feature | Description |
|---------|-------------|
| Student Registration & Login | Students register with their ID, course, year, and section |
| Certificate Upload | Students submit certificates for admin review and approval |
| Portfolio View | Displays approved certificates and attended events |
| Event Management | Organizers create, edit, and delete events |
| QR Attendance Scanner | Organizers scan student QR passes to record attendance |
| Admin Dashboard | Statistics, charts, and system-wide management |
| Audit Trail | Immutable log of all system actions |
| Global Search | Admins search across students, organizers, events, and certificates |

---

## 2. Mobile Application

### Purpose

The mobile application extends PORTIFY to allow students and organizers to access the system conveniently on their smartphones — particularly in environments where desktop access is not available, such as during on-campus events.

### Development Platform and Technologies

| Component | Technology |
|-----------|-----------|
| Mobile Framework | **Cap  acitor** (wraps the web app as a native Android app) |
| Frontend | Vanilla HTML5, CSS3, JavaScript |
| Database | Supabase (PostgreSQL) |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| QR Scanning | Html5-QrCode library |
| Charts | ApexCharts |
| Offline Storage | IndexedDB + localStorage |
| Background Sync | Custom offline-sync.js with IndexedDB queue |
| Build Tool | Android Studio + Gradle |

### Why Capacitor

Capacitor was chosen because PORTIFY is already a fully responsive mobile-first web application. Capacitor wraps the existing web codebase into a native Android APK without requiring a full rewrite, while still providing access to native device capabilities like the camera for QR scanning.

---

## 3. Core Features Implemented in the Mobile App (5+)

### Feature 1 — Student Login & Registration

Students log in using their Student ID and password. The mobile app authenticates through Supabase Auth, stores session tokens in localStorage for offline persistence, and automatically restores the session on app launch.

**Integration:** Supabase Auth `signInWithPassword()` → student table lookup by email

---

### Feature 2 — Events Page with QR Pass

Students browse all campus events grouped by status (Upcoming, Ongoing, Concluded). For any active or upcoming event, they can generate a **digital QR attendance pass** directly on their phone.

The QR code encodes a JSON payload:
```json
{
  "studentID": "DRD05150100",
  "eventID": "EVT0311202682",
  "generatedAt": 1730000000
}
```

**Integration:** Events fetched from Supabase `event` table, QR rendered client-side using QRCode.js — no server call needed to display the pass.

---

### Feature 3 — Certificate Upload

Students fill out a certificate submission form and upload a file (image or PDF) directly from their phone's gallery or camera. The file is uploaded to **Supabase Storage** (`certificates` bucket) and a record is inserted into the `certificate` table with `status: pending`.

**Integration:** `sb.storage.from('certificates').upload()` → `sb.from('certificate').insert()`

---

### Feature 4 — Portfolio View

Students view their personal portfolio — all uploaded certificates (with approval status) and events they have attended. Data is fetched from Supabase and cached in IndexedDB for offline access.

**Integration:** Parallel queries on `certificate` and `event_participation` tables joined with student and event data.

---

### Feature 5 — Organizer QR Attendance Scanner

Organizers open the live scanner on their phone, point the camera at a student's QR pass, and the system automatically:
1. Verifies the event belongs to the organizer's organization
2. Checks the student's year level, section, and course against event targeting rules
3. Checks for duplicate attendance
4. Records the check-in in `event_participation`

If offline, the scan is queued in IndexedDB and synced automatically when internet is restored.

**Integration:** Html5-QrCode → Supabase `event_participation.insert()` or IndexedDB queue → auto-sync via `offline-sync.js`

---

### Feature 6 — Organizer Dashboard

Organizers see real-time statistics on their dashboard:
- Total events created
- Active/upcoming events count
- Total attendance logs
- Unique students attended
- Attendance per event (bar chart)
- Recent attendance table

**Integration:** Supabase queries on `event` and `event_participation` tables, results rendered with ApexCharts.

---

### Feature 7 — Admin Certificate Management

Admins review pending certificates submitted by students — view the uploaded file, approve or reject with a reason, and batch-process multiple certificates at once. Changes reflect immediately in the student's portfolio.

**Integration:** `sb.from('certificate').update({ status: 'approved' })` with audit log entry

---

## 4. Mobile-Specific Features (2+)

### Mobile-Specific Feature 1 — QR Code Scanner (Camera Access)

The app uses the device's rear camera via the **Html5-QrCode** library to scan student attendance QR passes in real time. This is a native mobile capability — the camera is accessed through the browser's `getUserMedia` API, which Capacitor bridges to the Android camera permission system.

**How it works:**
- Organizer opens scanner modal on the attendance page
- Camera activates with a reticle overlay
- QR payload is decoded in real time (10 fps)
- Student ID and Event ID are extracted and processed immediately
- Visual + audio feedback confirms successful or failed scan

**Android permission required:** `android.permission.CAMERA`

---

### Mobile-Specific Feature 2 — Offline Access with Background Sync

The mobile app works without internet connectivity using a two-layer offline system:

**Layer 1 — Service Worker Cache**
The app shell (HTML, CSS, JS files) is pre-cached by the service worker on first load. The app launches and renders even with no network.

**Layer 2 — IndexedDB Data Cache**
Key data (events, profile, attendance records, portfolio) is cached in IndexedDB after every successful online fetch. When offline, the app reads from this cache transparently.

**Layer 3 — Offline Attendance Queue**
When the QR scanner records attendance while offline, the record is stored in an IndexedDB queue (`pending_attendance` store). When the device reconnects, `offline-sync.js` automatically:
1. Reads all queued records
2. Batch-upserts them to Supabase `event_participation`
3. Removes successfully synced records from the queue
4. Refreshes the attendance table

This ensures zero attendance records are lost during offline events.

---

### Mobile-Specific Feature 3 — Camera/Image Upload for Certificates

Students can upload certificate images directly from their phone camera or gallery using the native file picker (`<input type="file" accept="image/*">`). Capacitor bridges this to the Android file picker and camera intent, allowing seamless file selection on mobile.

---

## 5. System Architecture and Integration

```
┌─────────────────────────────────────────────┐
│              PORTIFY Mobile APK             │
│         (Capacitor + Web App Shell)         │
│                                             │
│  ┌─────────────┐    ┌────────────────────┐  │
│  │  Student UI │    │  Organizer UI      │  │
│  │  Events     │    │  Scanner           │  │
│  │  Portfolio  │    │  Dashboard         │  │
│  │  Profile    │    │  Events Management │  │
│  └──────┬──────┘    └────────┬───────────┘  │
│         │                    │              │
│  ┌──────▼────────────────────▼───────────┐  │
│  │         supabase-config.js             │  │
│  │         window.sb (Supabase Client)   │  │
│  └──────────────────┬────────────────────┘  │
│                     │                       │
│  ┌──────────────────▼────────────────────┐  │
│  │          offline-sync.js              │  │
│  │     IndexedDB Queue + Auto-sync       │  │
│  └───────────────────────────────────────┘  │
└─────────────────────┬───────────────────────┘
                      │ HTTPS
                      ▼
        ┌─────────────────────────┐
        │      SUPABASE           │
        │                         │
        │  ┌─────────────────┐    │
        │  │  Auth           │    │
        │  │  (JWT tokens)   │    │
        │  └─────────────────┘    │
        │  ┌─────────────────┐    │
        │  │  PostgreSQL DB  │    │
        │  │  (9 tables)     │    │
        │  │  RLS Policies   │    │
        │  └─────────────────┘    │
        │  ┌─────────────────┐    │
        │  │  Storage        │    │
        │  │  (avatars,      │    │
        │  │   certificates, │    │
        │  │   events)       │    │
        │  └─────────────────┘    │
        └─────────────────────────┘
```

### Data Flow

1. **Login:** App → Supabase Auth `signInWithPassword()` → JWT token stored in localStorage → all subsequent requests use this token
2. **Events:** App → `sb.from('event').select()` → data cached in IndexedDB → displayed on screen
3. **Attendance:** Scanner decodes QR → `sb.from('event_participation').insert()` → if offline, stored in IndexedDB queue → synced on reconnect
4. **Certificate upload:** File selected → `sb.storage.from('certificates').upload()` → public URL returned → `sb.from('certificate').insert()` with URL

### Security

- **Row Level Security (RLS)** enabled on all 9 tables
- Students can only read/update their own rows
- Organizers can only manage their own events
- Admins have full access via role metadata
- All sensitive actions logged to `audit_trail` table

---

## 6. UI/UX Design

### Design Principles

- **Mobile-first layout** — all pages designed for 375px viewport, responsive up to desktop
- **Bottom navigation bar** — primary navigation for students (Home, Events, Upload, Portfolio, Profile)
- **Bottom sheet drawer** — secondary navigation for organizers and admins on mobile
- **Touch targets** — all buttons minimum 44px height for comfortable tapping
- **Dark header with light content** — high contrast for outdoor readability (important for event scanning)
- **Visual feedback** — green/red feedback cards on scanner result, toast notifications for all actions

### Color Scheme

| Element | Color |
|---------|-------|
| Primary | `#1E3A5F` (Navy Blue) |
| Accent | `#6366F1` (Indigo) |
| Success | `#22C55E` (Green) |
| Warning | `#F59E0B` (Amber) |
| Error | `#EF4444` (Red) |
| Background | `#F8FAFC` (Light Gray) |

### Navigation Structure

```
Student App
├── Home (landing/events overview)
├── Events (browse, QR pass)
├── Upload (certificate submission)
├── Portfolio (certificates + attended events)
└── Profile (edit info, change password)

Organizer App
├── Dashboard (stats + charts)
├── Events (create, edit, delete)
├── Scan (QR scanner)
├── Attendance (records + export)
└── Account (settings)

Admin App
├── Dashboard (system overview + charts)
├── Certificates (review + approve/reject)
├── Events (all events)
├── Attendance (all records)
└── More → Users, Organizers, Settings
```

---

## 7. Testing Procedures and Results

### Test Cases

| # | Feature | Test | Expected Result | Actual Result | Status |
|---|---------|------|-----------------|---------------|--------|
| 1 | Student Login | Login with valid ID + password | Redirect to home | ✅ Redirected | PASS |
| 2 | Student Login | Login with lowercase ID | Should work (auto-uppercase) | ✅ Works | PASS |
| 3 | Student Login | Login with wrong password | "Invalid credentials" error | ✅ Error shown | PASS |
| 4 | QR Pass | Generate QR for active event | QR renders with student + event data | ✅ QR renders | PASS |
| 5 | QR Scanner | Scan valid student QR for correct event | "Attendance Recorded" feedback | ✅ Recorded | PASS |
| 6 | QR Scanner | Scan student from wrong year level | "Not Eligible" feedback | ✅ Blocked | PASS |
| 7 | QR Scanner | Scan same student twice | "Already Checked In" feedback | ✅ Blocked | PASS |
| 8 | QR Scanner | Scan event from different organization | "Access Denied" feedback | ✅ Blocked | PASS |
| 9 | Offline Scan | Scan with no internet | Queued in IndexedDB | ✅ Queued | PASS |
| 10 | Offline Sync | Reconnect after offline scan | Record synced to Supabase | ✅ Synced | PASS |
| 11 | Certificate Upload | Upload image file | Uploaded to Supabase Storage | ✅ Uploaded | PASS |
| 12 | Certificate Upload | Submit without file | Validation error shown | ✅ Blocked | PASS |
| 13 | Portfolio | View after cert approval | Approved badge shows | ✅ Shows | PASS |
| 14 | Same-org scanning | Organizer scans another org's event | "Access Denied" | ✅ Blocked | PASS |
| 15 | Same-org scanning | Same-org organizer scans event | Allowed to scan | ✅ Allowed | PASS |
| 16 | Admin Dashboard | Load charts | Correct data in all 4 charts | ✅ Correct | PASS |
| 17 | Audit Trail | Approve a certificate | Entry logged in audit_trail | ✅ Logged | PASS |
| 18 | Session restore | Reopen app after closing | Session restored, no login needed | ✅ Restored | PASS |

### Bugs Found and Fixed

| Bug | Root Cause | Fix |
|-----|-----------|-----|
| "Invalid Student ID" on login | Case-sensitive DB query, student typed lowercase | Added `.toUpperCase()` to ID input before query |
| Portfolio shows "Unable to Load" | Column named `certificationID` in DB vs `certificateID` in JS | Renamed column in Supabase, updated all JS references |
| Events page shows Nov 3 instead of Nov 2 | Datetime stored as naive UTC, displayed without timezone conversion | Used `new Date(...T...Z).toISOString()` for storage, `toLocaleString()` for display |
| Scanner always shows "Event not found" | Column `status` renamed to `eventStatus` but query not updated | Updated all `event.status` → `event.eventStatus` references |
| "Restoring session..." hang on APK | Supabase CDN loaded from jsdelivr.net — fails with no internet | App loads from Vercel URL via `server.url` in capacitor.config.json |
| `participationID` null violation | UUID PK had no default value | `ALTER TABLE ... SET DEFAULT gen_random_uuid()` |
| Profile shows "Student record not found" | `username` missing from localStorage after navigation | Added self-heal in `loadProfileData()` to look up studentID from live Supabase session |

---

## 8. Challenges and Solutions

| Challenge | Solution |
|-----------|---------|
| PHP backend removal | Replaced all 50+ PHP endpoints with Supabase JS queries using `supabase-js` client |
| Session persistence across pages | Implemented self-healing session restore — if localStorage is empty, look up studentID by email from Supabase Auth session |
| Offline attendance in poor-connectivity venues | Built IndexedDB queue with automatic background sync when connectivity returns |
| Timezone mismatch (events showing wrong date) | Stored all dates as UTC ISO strings, displayed using `toLocaleString()` with device timezone |
| APK stuck on splash screen | Switched to `server.url` pointing to Vercel — app always loads the latest version |
| RLS blocking login lookups | Added `anon_read_student` SELECT policy since login requires email lookup before authentication |
| Camera permission on Android | Html5-QrCode handles `getUserMedia`, Capacitor bridges to Android camera permission system automatically |

---

## 9. Screenshots

> Add screenshots here — suggested screens:
> - Student login page
> - Events page with QR pass
> - QR scanner in action
> - Portfolio with certificates
> - Organizer dashboard
> - Admin dashboard with charts
> - Attendance records

---

## 10. Deliverables Checklist

| Deliverable | Status |
|-------------|--------|
| ✅ Working existing web application | https://portify-sable.vercel.app |
| ✅ Developed mobile application | Android APK (Capacitor) |
| ✅ Source code — web application | GitHub repository |
| ✅ Source code — mobile (Android project) | `android/` folder in repository |
| ✅ APK file | Built via Android Studio |
| ✅ Deployment link | https://portify-sable.vercel.app |
| ✅ Project documentation | This document |
| ⏳ Video presentation | To be recorded |

---

## 11. Future Improvements

- **Push Notifications** — notify students when certificates are approved/rejected using Firebase Cloud Messaging
- **Biometric Login** — fingerprint authentication for faster organizer login at events using Capacitor Biometric Auth plugin
- **GPS Geofencing** — only allow QR check-in when student's location matches the event venue
- **Student Feedback** — post-event rating and comments system (table already exists in DB)
- **Certificate Verification QR** — public QR on each approved certificate linking to a verification page
- **Batch Import** — admin uploads CSV of students for bulk registration
- **Analytics Export** — admin exports dashboard charts as PDF report

---

## 12. Technologies Summary

| Category | Technology | Purpose |
|----------|-----------|---------|
| Mobile Framework | Capacitor 5 | Wraps web app as Android APK |
| Frontend | HTML5, CSS3, Vanilla JS | UI and logic |
| Database | Supabase (PostgreSQL) | All data storage |
| Auth | Supabase Auth | JWT-based authentication |
| File Storage | Supabase Storage | Certificates, avatars, event banners |
| Web Hosting | Vercel | Static site hosting with clean URL routing |
| QR Library | Html5-QrCode | Real-time QR scanning via device camera |
| Charts | ApexCharts | Dashboard visualizations |
| Offline DB | IndexedDB | Local data caching and scan queue |
| Service Worker | Custom sw.js | App shell caching |
| Build Tool | Android Studio + Gradle | APK compilation |
| Version Control | Git + GitHub | Source code management |
