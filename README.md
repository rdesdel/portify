# PORTIFY

**PORTIFY** is a student portfolio and event attendance management system built for university use. It allows students to build a digital portfolio of achievements, organizers to manage events and track attendance via QR scanning, and administrators to oversee the entire system.

🌐 **Live Demo:** [https://portify-sable.vercel.app](https://portify-sable.vercel.app)

---

## Features

### Student Side
- Register and log in with a student ID
- View and update personal profile (bio, skills, GitHub, LinkedIn)
- Browse upcoming, ongoing, and concluded events
- Generate a QR attendance pass for events
- Upload certificates from competitions, seminars, and workshops
- View personal portfolio — approved certificates and events attended

### Organizer Side
- Create and manage events with targeting by year level, section, and course
- Live QR code attendance scanner (works offline — syncs when back online)
- Manual attendance marking by student ID
- Export attendance records as CSV
- Implementation plan builder per event (objectives, timeline, budget, committees)
- Dashboard with attendance statistics and charts
- Same-organization scanner sharing — multiple organizers can scan the same event

### Admin Side
- Dashboard with certificate approval chart, event participation trends, and course breakdown
- Certificate review — approve or reject student-submitted certificates
- User management — view, edit, and delete student accounts
- Organizer management — create, update, and deactivate organizer accounts
- Event management — view all events across all organizers
- Attendance management — view all attendance records with student details
- Global search (Ctrl+K) — search students, organizers, events, and certificates
- System audit trail — immutable log of all admin and organizer actions
- Admin settings — manage administrator accounts and change passwords

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla HTML, CSS, JavaScript |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth |
| File Storage | Supabase Storage |
| Hosting | Vercel |
| Mobile | Capacitor (Android APK) |
| QR Scanning | Html5-QrCode |
| Charts | ApexCharts |
| Offline Support | IndexedDB + Service Worker |

---

## Architecture

```
PORTIFY
├── views/
│   ├── auth/          # Login, register pages
│   ├── admin/         # Admin dashboard, certificates, users, events, attendance
│   ├── organizer/     # Organizer dashboard, events, attendance, settings
│   └── *.html         # Student pages (events, portfolio, profile, upload)
├── assets/
│   ├── js/            # All JavaScript modules
│   └── css/           # Stylesheets per page
├── android/           # Capacitor Android project
├── capacitor.config.json
├── vercel.json        # Clean URL routing for Vercel
└── sw.js              # Service worker for offline caching
```

---

## Database Schema

Built on Supabase (PostgreSQL) with Row Level Security enabled:

- `student` — student accounts and profile data
- `organizer` — organizer accounts
- `admin` — administrator accounts
- `event` — events with targeting (year level, section, course)
- `event_participation` — attendance records (uuid PK, auto-generated)
- `certificate` — student-submitted certificates with approval status
- `audit_trail` — immutable log of all system actions
- `event_implementation_plan` — per-event planning documents
- `feedback` — event feedback records

---

## Offline Support

PORTIFY supports partial offline functionality:

- **App shell** cached by service worker — loads without internet
- **Events, profile, portfolio, attendance** cached in IndexedDB on first load
- **QR scanner** queues attendance records offline → auto-syncs when back online
- **Login** works offline for returning users via cached credentials

> First use requires internet to authenticate and cache data.

---

## Deployment

### Web (Vercel)
The project deploys as a static site. `vercel.json` handles all clean URL routing.

```bash
vercel --prod
```

### Android APK
Built with Capacitor, loading the live Vercel URL.

```bash
npx cap sync android
npx cap open android
# Build → Build APK in Android Studio
```

---

## Local Development

1. Clone the repo
2. Serve with any static file server or XAMPP
3. Update `assets/js/supabase-config.js` with your own Supabase project URL and anon key
4. Open `http://localhost/` in your browser

---

## Security

- Row Level Security (RLS) enabled on all Supabase tables
- Students can only read/update their own data
- Organizers can only manage their own events
- Admins have full access via the admin role
- All key actions logged to the audit trail

---

## Screenshots

> Add screenshots here

---

## License

MIT License — feel free to use this as a reference for your own projects.
