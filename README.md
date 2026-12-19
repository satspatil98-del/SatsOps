# SatsOps

A personalised lifestyle-planning app for students, working professionals and freelancers. It brings fixed schedules, tasks, shopping and spending into one daily plan, and adds a restrained XP and levelling system that rewards follow-through.

**Live app:** https://satspatil98-del.github.io/SatsOps/ (share this link: each person signs in with Google, gets their own planner, and can install SatsOps like an app from Settings → Install the app).

<p>
  <img src="docs/play/1-dashboard.png" alt="Dashboard" width="200">
  <img src="docs/play/4-tasks.png" alt="Tasks" width="200">
  <img src="docs/play/5-cart-compass.png" alt="Cart Compass" width="200">
  <img src="docs/play/7-burn-rate.png" alt="Burn Rate" width="200">
</p>

## What it does

- **Home screen:** a **Today** card with a living sky for the hour, today's progress ring, commitments and free time left, and your level and XP. Below it, mini tabs on phones (swipe between them) and every card at once on a computer: **Your day**, **Cart Compass**, **This week** and **Burn Rate**.
- **Tasks:** create, edit and prioritise (P1–P4), search and filter, and repeat them every day, every weekday, on chosen days or monthly. Ticking one off earns XP.
- **My Schedule:** day, week and month views of classes, exams, events and planned tasks, with the free time in between.
- **Fixed Timetable:** your weekly classes and commitments, with a first and last day, and one-off exams and events with countdowns.
- **Add from a photo or a file:** a screenshot of an email or notice (light or dark mode), a photo of a printed timetable, or a PDF, Excel, Word or CSV file. Everything is read in your browser and never uploaded; nothing is saved until you check it.
- **Cart Compass:** a shopping list by priority, with totals and what you bought this week.
- **Burn Rate:** type `chai 25` to note a spend; see today's, this week's and this month's totals and a Top 10 of where your money goes.
- **Accounts and sync:** Google sign-in; every account starts from zero and syncs between your devices. Send feedback from the menu; delete your account any time from Settings.

<p>
  <img src="docs/play/2-your-day.png" alt="Your day" width="200">
  <img src="docs/play/3-week.png" alt="This week" width="200">
  <img src="docs/play/6-day-dark.png" alt="My Schedule in dark mode" width="200">
</p>

See [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) for the vision, the decisions and the roadmap, and [`CLAUDE.md`](CLAUDE.md) for the development conventions.

## Getting started

Requires **Node.js 22.22 or newer**.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest suite |

Data is stored in your browser's `localStorage` (and, when signed in, synced to your account). Without sign-in switched on, the local build starts with a sample week; to start over, use **Settings → Reset sample data**.

Without Supabase settings the app runs without sign-in, as above. To switch on Google sign-in and feedback, follow [`docs/accounts-setup.md`](docs/accounts-setup.md) (about 15 minutes; Supabase free plan and Google Cloud).

`npm run dev` and `npm run build` first copy the OCR engine and English language data into `public/ocr/` (about 7 MB, served locally, downloaded by the browser on the first scan only).

## Deployment

Every push to `main` runs lint and tests in GitHub Actions and, if they pass, publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). One-time setup: **Settings → Pages → Source: GitHub Actions**. The build uses `BASE_PATH=/SatsOps/` so the app runs from the repository's sub-path. The Supabase Project URL and publishable key are passed to the build too; they are public by design, and Row-Level Security (`supabase/schema.sql`) protects the data.

## Tech stack

React 19 · Vite 8 · Tailwind CSS 4 · React Router 8 · lucide-react · tesseract.js (in-browser OCR) · pdfjs-dist · Supabase (Google sign-in, sync, feedback) · Vitest + Testing Library

## Licence

**All rights reserved.** SatsOps is not open source: you may use the app and install it, but you may not copy, change, publish or reuse its code without the owner's written permission. See [`LICENSE`](LICENSE). Only the owner can change the code or publish updates.
