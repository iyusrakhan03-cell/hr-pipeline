# Hiring Pipeline (HR demo)

Candidates apply through a public form. HR sees them on a drag-and-drop pipeline, opens their profile (preferences, CV, previous employers and reference contacts) and sends templated, personalised emails to the candidate or to a previous employer from Gmail.

## Tech stack

- **Next.js 16** (App Router, server actions, React 19) + **TypeScript** + **Tailwind CSS 4**
- **Gmail**: sending via SMTP (nodemailer) and reading replies via IMAP (imapflow), matched to the original email by `In-Reply-To`
- **Claude API** (`@anthropic-ai/sdk`, structured outputs with Zod) for CV extraction and candidate summaries, with a non-AI fallback
- CV parsing: unpdf (PDF), mammoth (DOCX)
- Calendar invites as `.ics` files + Google Calendar links
- Demo storage: a JSON file with a serialized write queue (designed to swap for Supabase/Postgres)

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

- HR login: `/login`, password `demo1234` (change it with `HR_PASSWORD`)
- Public form: `/apply`, or `/apply/<job-slug>` for a specific role. Add `?source=linkedin` to tag where the applicant came from.
- Demo data (20 candidates) is created automatically in `data/db.json`. Use **Reset demo** in the header to restore it.

## Sending real email from Gmail

1. On the Gmail account HR sends from, turn on 2-Step Verification.
2. Create an App Password: Google Account → Security → App passwords.
3. Copy `.env.example` to `.env.local` and set `GMAIL_USER` and `GMAIL_APP_PASSWORD`.
4. Restart the app. The header shows **Gmail connected**.

Without these settings, emails are recorded as *simulated*. Demo addresses ending in `.example` are never sent, even when Gmail is connected. To test, type your own address into the "To" box.

## Features added in round 2

- **Replies come back into the app**: with Gmail connected, the app reads the inbox every minute (and on "Check replies"), matches each reply to the email it answers, and shows it in the candidate's Conversation with a "new" badge. In demo mode, use "Simulate a reply" on any sent email.
- **Automatic follow-ups**: reference requests get a polite reminder after N days (Automations page) if the company hasn't replied. A reply cancels it.
- **Interview booking**: "Schedule interview" on a candidate page offers time slots; the candidate picks one on a public link, gets a calendar invite (.ics + Google Calendar link), and moves to Interview.
- **CV auto-fill**: candidates upload a CV first and the form fills itself (AI with `ANTHROPIC_API_KEY`, a basic reader without).
- **AI candidate summary**: a 4-line summary at the top of each profile.
- **Group email**: "Select" on the pipeline, tick candidates, send one personalised template to all.
- **Stage emails**: moving a card can offer (or automatically send) the matching email. Set on the Automations page.
- **Reports**: funnel, applicants per job, sources, time in each stage, reference reply rates.

All of these work while HR has the app open. Once online, point a scheduler at `/api/cron` (see `.env.example`) so they also run overnight.

## Salary-history rule

Reference templates use `{{salary_question}}`. It is left out automatically for candidates in places that ban salary-history questions (about 20 US states, DC, Puerto Rico and two Canadian provinces; see `src/lib/salaryRules.ts`), and HR sees a warning explaining why.

## Going live later

`src/lib/db.ts` stores everything in one JSON file, which is fine for a demo but won't persist on Vercel. To go live, swap it for Supabase (same `readDb`/`updateDb` interface), move CV files to storage, and replace the shared password with real user accounts.
