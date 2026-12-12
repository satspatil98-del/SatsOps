# SatsOps

A personalised lifestyle-planning app for students, working professionals and freelancers. It brings fixed schedules, tasks, habits and goals into one daily plan, and adds a restrained XP and levelling system that rewards follow-through.

**Live app:** https://satspatil98-del.github.io/SatsOps/ (sample data; anything you add stays in your own browser)

![Dashboard](docs/screenshots/dashboard-desktop.png)

## Status

**Phases 1 and 2 are complete, and Phase 3 is under way:** the app shell and interactive dashboard, light and dark themes, a responsive layout, and now:

- **Tasks:** create, edit, delete, prioritise (P1–P4), search and filter, grouped by due date. Completing a task earns XP; deleting it takes the XP back.
- **One Add menu, three ways in:** on the Dashboard, My Schedule, Tasks and Fixed Timetable, choose **Add** and type an item in, take it **from a photo**, or take it **from a file**.
  - **From a photo:** a screenshot of an email or notice, or a photo of a printed timetable. Try **Try a sample email**.
  - **From a file (new):** a PDF (typed or scanned), Excel, Word or CSV file. Weekly timetables become recurring classes; exam dates become exams, with optional revision tasks. Try **Try a sample timetable**.
  - **Update by re-uploading:** upload the newer version of a timetable and SatsOps shows what is new, what changed ("Was: Fri 2:00 pm"), what is already saved and what was dropped. Nothing is saved until you confirm.
  - Everything is read in your browser; your files are never uploaded.
- **Fixed Timetable:** your weekly classes and commitments, plus one-off exams and events with countdowns. Both feed the dashboard's schedule.
- **My Schedule:** a calendar with day, week and month views. Classes, exams, events and planned tasks are colour-coded, free time between them is shown ("1h 55m free"), and the next exam counts down. Swipe between days on a phone, or use T, ←, → and D, W, M on a keyboard. Tap anything to edit it.

![My Schedule: week view](docs/screenshots/schedule-week-desktop.png)

![The Add menu](docs/screenshots/add-menu.png)

![Add from a file: reviewing a timetable upload](docs/screenshots/add-from-file-review.png)

![Add from photo: review step](docs/screenshots/add-from-photo-review.png)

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

Data is stored in your browser's `localStorage`. To start over, use **Settings → Reset sample data**.

`npm run dev` and `npm run build` first copy the OCR engine and English language data into `public/ocr/` (about 7 MB, served locally, downloaded by the browser on the first scan only).

## Deployment

Every push to `main` runs lint and tests in GitHub Actions and, if they pass, publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). One-time setup: **Settings → Pages → Source: GitHub Actions**. The build uses `BASE_PATH=/SatsOps/` so the app runs from the repository's sub-path.

## Tech stack

React 19 · Vite 8 · Tailwind CSS 4 · React Router 8 · lucide-react · tesseract.js (in-browser OCR) · Vitest + Testing Library
