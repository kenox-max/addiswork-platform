# AddisWork — Ethiopian Job Application Platform

AddisWork is a full-stack career discovery, ATS CV builder, recruitment pipeline, and application tracking platform built for Ethiopian job seekers, fresh graduates, NGOs, and employers.

## Core Features

### For Job Seekers
- **Job Discovery & Search**: Filter active opportunities across 13 Ethiopian sectors (Software Engineering, IT, Accounting & Finance, NGO/Government, Graduate Trainee, Internships, etc.) and major Ethiopian cities (`Addis Ababa`, `Hawassa`, `Adama`, `Bahir Dar`, `Mekelle`, `Dire Dawa`, `Jimma`, Remote Ethiopia) with ETB salary filters and sorting.
- **Professional CV Builder & A4 PDF Export**: Build structured resumes across 10 sections (`Personal Info`, `Summary`, `Education`, `Experience`, `Internships`, `Skills`, `Projects`, `Certifications`, `Languages`, `References`), switch between 4 ATS-friendly templates (`Modern`, `Minimal ATS`, `Graduate`, `Technical`), reorder sections, track completeness, export real A4 PDFs (`jsPDF`), and request human CV reviews.
- **AI Career Assistant**: Grounded server-side Gemini optimization for summaries, ATS keyword checks, experience bullet refinement, and tailored cover letters without fabricating facts.
- **Job Application Workflow**: Apply with a saved CV or upload a PDF CV, attach a cover letter, answer employer screening questions, track status updates (`Submitted`, `Under Review`, `Shortlisted`, `Interview`, `Rejected`, `Hired`, `Withdrawn`), and withdraw active applications. Duplicate applications to the same job are prevented at the database level.
- **Application Tracker**: Track both platform applications and external opportunities in Kanban, List, and Calendar views.
- **Telegram Job Alerts**: Link a Telegram username/Chat ID and configure category, city, and experience filters with instant, daily, or weekly alert preferences.

### For Employers & Recruiters
- **Company Profile & Verification**: Create company profiles and submit TIN + Business License details for admin verification (`Verified Ethiopian Employer` badge).
- **Job Posting & Anti-Scam Check**: Submit full job listings with ETB salary ranges, screening questions, and automated server/client scam detection (`registration fee`, `Telebirr fee`, malformed URLs).
- **Applicant Pipeline**: Review candidate applications, download uploaded PDFs or inspect structured CVs, update statuses (`Under Review`, `Shortlisted`, `Interview`, `Rejected`, `Hired`), store private recruiter notes, and notify applicants.
- **Featured Listings & Subscriptions**: Upgrade employer hiring plans or promote listings using Ethiopian payment methods (Telebirr, CBE Birr, Bank Transfer) with generated reference codes.

### For Administrators
- **Role-Based Admin Console**: Review pending jobs, approve/reject/suspend listings, verify company TIN/license submissions, resolve user scam reports, approve ETB payment proofs, manage platform pricing/settings, review CV feedback requests, and inspect audit logs.

---

## Technology Stack
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, jsPDF
- **Backend**: Express (`server.ts`) with Firebase Admin token verification, rate limiting, Gemini AI (`@google/genai`), and Telegram Bot API integration
- **Database & Auth**: Firebase Authentication & Cloud Firestore with strict `firestore.rules`
- **Testing**: Vitest (`vitest`) & Firebase Security Rules ESLint (`@firebase/eslint-plugin-security-rules`)

---

## Environment Variables

Copy `.env.example` or configure secrets in your hosting environment:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional (for AI features) | Server-side Gemini API key for CV optimization & cover letter drafting |
| `TELEGRAM_BOT_TOKEN` | Optional (for Telegram alerts) | Telegram Bot token from `@BotFather` kept strictly on the server |
| `TELEGRAM_WEBHOOK_SECRET` | Optional | Shared secret validating `/api/telegram/webhook` requests |
| `APP_URL` | Runtime | Public base URL of the deployed app |
| `PORT` | Optional (default `3000`) | HTTP server port |

---

## External Service Setup

1. **Firebase Authentication & Firestore**
   - `firebase-applet-config.json` stores the client Firebase config and Firestore database ID.
   - `firestore.rules` enforces RBAC, email verification on mutations, duplicate application prevention, and PII isolation.
   - Google Sign-In works immediately. To allow Email/Password sign-up as well, enable **Email/Password** under **Firebase Console > Authentication > Sign-in method**.
   - Validate and deploy rules whenever updated:
     ```bash
     npx eslint firestore.rules
     ```
2. **Telegram Bot Alerts**
   - Create a bot via `@BotFather` on Telegram and set `TELEGRAM_BOT_TOKEN` in server secrets.
   - Point your bot webhook to `https://<your-domain>/api/telegram/webhook` (and optionally set `TELEGRAM_WEBHOOK_SECRET`) so `/start` replies with the user's Chat ID.

---

## Local Development, Testing & Production

```bash
# Install dependencies
npm install

# Run automated unit and security rules structural tests
npm test

# Type-check TypeScript
npm run lint

# Run development server (Express + Vite middleware on port 3000)
npm run dev

# Build for production and start production server
npm run build
NODE_ENV=production npm start
```

### Publishing Outside AI Studio (Render / Railway / Docker / Cloud Run)
1. **Push or Export to GitHub** (or build directly with the included `Dockerfile`).
2. **Deploy**:
   - **Render**: Create a **New Blueprint** or **Web Service** from the repo (uses `render.yaml`: build `npm install && npm run build`, start `NODE_ENV=production npm start`).
   - **Railway / Cloud Run / Fly.io**: Deploy using the included `Dockerfile` (Node 22, port `3000`).
3. **Set Environment Variables** on the host: `NODE_ENV=production`, `APP_URL=https://<your-live-domain>`, `GEMINI_API_KEY`, and optionally `TELEGRAM_BOT_TOKEN` & `TELEGRAM_WEBHOOK_SECRET`.
4. **Add Your Domain to Firebase**: In Firebase Console (`Authentication > Settings > Authorized domains`), add your new live domain (e.g. `your-app.onrender.com`) so Google Sign-In works.

---

## Current Limitations & Operational Notes
- **Ethiopian Payment Verification**: Telebirr, CBE Birr, and Bank Transfer workflows generate verifiable reference numbers (`AW-...`) and store user-submitted transaction proofs. Payment approval is manually verified by an Administrator in the Admin Dashboard until direct merchant API credentials (Telebirr / CBE commercial merchant keys) are integrated.
- **Email/Password Sign-In**: Depends on the Email/Password provider being enabled in the Firebase Console; Google Sign-In is available immediately as the primary verified flow.
- **Telegram Delivery**: Live bot messages require `TELEGRAM_BOT_TOKEN` to be set on the server; otherwise, user alert preferences still save to Firestore cleanly.
