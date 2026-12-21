# SatsOps: Project Context

> **Status:** Phase 3 is **in progress**. Steps **3a (My Schedule calendar)** and **3b (Add menu and Add from a file)** are complete. Before 3c, at the user's request, **Phase 6a (Google sign-in, a setup screen and feedback)** was pulled forward so friends can try a shareable link: it is built, tested and live (Supabase project in Mumbai, Google client published), and the user confirmed real Google sign-in on a phone. **3c step 1 (a simpler four-block dashboard and a time-of-day sky background)** is built and live, followed by a more eye-catching background the user asked for (a living sky in the Today card and a drifting aurora behind every page). Next is 3c step 2 (Plan my day), then step 3 (calendar export and share card). Phases 1 and 2 are complete.
> **Last updated:** 12 December 2026

This document is the single source of truth for *what* SatsOps is, *why* it is built the way it is, and *where* it stands. Update it at the end of every feature (see `CLAUDE.md`).

---

## 1. Product vision

SatsOps is a personalised lifestyle-planning web application. It helps students, working professionals, freelancers and other individuals organise their daily lives. It combines the fixed parts of a week (classes, shifts, meetings) with the flexible parts (tasks, habits, goals) and turns the result into a realistic daily plan.

A restrained, game-inspired progression system (XP, levels, achievements) rewards follow-through without making the product feel childish.

**North-star outcome:** users finish more of what they planned and keep a healthy balance between productivity, personal development and lifestyle.

### Core user capabilities

| # | Capability | Notes |
|---|---|---|
| 1 | Upload existing fixed schedules | PDF, Excel and image, with manual entry as the fallback |
| 2 | Add personal and professional tasks | Priority, due date, estimated duration and category |
| 3 | Manage daily activities | A day view that combines fixed blocks and flexible tasks |
| 4 | Organise available time | Free-slot detection and daily schedule generation |
| 5 | Track habits and goals | Streaks, check-ins and milestone progress |
| 6 | Earn XP for completing activities | Every XP change is recorded in an append-only ledger |
| 7 | Level up and unlock achievements | Rank titles, badges and progress bars |

---

## 2. Requirements analysis

### 2.1 Target users and occupation types

The occupation type changes **defaults**, not features. All users get the same app, with different starting templates.

| Occupation | Typical fixed schedule | Default emphasis |
|---|---|---|
| Student | Lectures, labs, exams | Study blocks, assignment deadlines, exam prep |
| Working professional | Office hours, recurring meetings | Deep work, commute, work–life balance |
| Freelancer | Few fixed blocks, client calls | Client projects, billable focus time, flexible days |
| Other | User-defined | A blank template |

### 2.2 Functional areas mapped to the domain

| Requirement | Domain area | Phase |
|---|---|---|
| Dashboard overview | Aggregates every area | 1 |
| Navigation and app shell | Layout | 1 |
| Personal task creation and prioritisation | Tasks | 2 |
| Fixed and flexible schedules (manual entry) | Timetable | 2 |
| Daily schedule generation | Scheduling engine | 3 |
| Habit tracking | Habits | 4 |
| Goals | Goals | 4 |
| XP, levels and badges (full engine) | Gamification | 5 |
| Multiple users and occupation onboarding | Auth and profiles (Supabase) | 6 |
| PDF, Excel and image timetable uploads | Import pipeline | 7 |
| Notifications | Notifications | 8 |
| Weekly productivity reports | Reporting | 8 |

### 2.3 Core domain model (draft)

Every entity carries `id` (UUID), `userId`, `createdAt` and `updatedAt` from day one, so the move to Supabase in Phase 6 does not need a data reshape.

| Entity | Key fields | Notes |
|---|---|---|
| **UserProfile** | name, occupationType, timezone, dayStart, dayEnd, theme | `dayStart` and `dayEnd` bound schedule generation |
| **FixedEvent** | title, category, daysOfWeek[], startTime, endTime, location, validFrom, validTo, source (`manual` / `upload`) | A recurring weekly block, such as a lecture or a shift |
| **Task** | title, notes, priority (P1–P4), dueDate, estimatedMinutes, category, status, completedAt | A flexible item the scheduler places into free time |
| **Event** | title, type (`exam` / `event`), date, startTime?, endTime?, location, notes, source (`manual` / `photo`), linkedTaskIds[] | A one-off dated commitment, such as an exam. No start time means all day. Deadlines are stored as tasks, not events. Added in Phase 2 (schema v2) |
| **ScheduleBlock** | date, startTime, endTime, kind (`fixed` / `task` / `break`), refId | A generated day plan that the user can override |
| **Habit** | title, frequency (daily / weekdays / n-per-week), targetPerPeriod, log[] (dates) | Streaks are derived from the log, never stored |
| **Goal** | title, description, targetDate, milestones[], linkedTaskIds[], linkedHabitIds[] | Progress is derived from milestones and links |
| **XpEvent** | sourceType, sourceId, amount (±), reason, occurredAt | An append-only ledger. Total XP and level are derived from it |
| **Achievement** | key, title, description, icon, tier, criteria | Static definitions held in code |
| **UserAchievement** | achievementKey, unlockedAt | Unlock records |
| **Notification** | type, title, body, scheduledFor, readAt | Phase 8 |

### 2.4 Key risks and how the design handles them

| Risk | Mitigation |
|---|---|
| **Timetable uploads vary wildly** (scanned images, merged Excel cells, multi-week PDFs) | Normalise every upload into `FixedEvent` drafts, then require a review-and-confirm grid before saving. Manual entry always works. Ship Excel first, then PDF, then image. |
| **Schedule generation can feel arbitrary** | Use a deterministic, explainable greedy algorithm (Phase 3). Every placement has a reason, and the user can override any block. |
| **XP can be gamed or drift out of sync** | Use an append-only XP ledger. Un-completing a task writes a negative entry, and totals are always recomputed from the ledger. |
| **Backend lock-in or a painful migration** | Put all data access behind an async service layer now. Phase 6 swaps the implementation, not the call sites. |
| **Time zones and "today"** | Store calendar dates as local `YYYY-MM-DD` strings, store instants as ISO timestamps, and keep the user's timezone on the profile. |
| **The gamification looks childish** | Use one restrained gold accent, thin progress bars, rank titles instead of cartoon badges, and no confetti by default. |

---

## 3. Technical decisions (approved 11 Dec 2026)

| # | Decision | Choice | Why |
|---|---|---|---|
| T1 | Build tool | **Vite 8** + `@vitejs/plugin-react` | Fast development server, and it is the standard for React SPAs |
| T2 | UI library | **React 19**, JavaScript (no TypeScript, by brief) | Per the brief. JSDoc on service functions documents data shapes |
| T3 | Routing | **React Router 8** (`react-router` package) in *data mode*: `createBrowserRouter` + `RouterProvider` | Nested layout routes for the app shell. Framework mode (SSR and file routes) is unnecessary for an SPA. `react-router-dom` is now a legacy alias |
| T4 | Styling | **Tailwind CSS 4** via `@tailwindcss/vite`. Semantic tokens (`bg-surface`, `text-ink`, `border-line` …) are CSS variables that flip between themes, plus `brand-*` and `xp-*` palettes in `@theme` | No config file needed. Most components need no `dark:` variants, and re-branding happens in one place |
| T5 | Icons | **lucide-react**, imported per icon | Tree-shakeable, with a consistent 1.5px stroke style |
| T6 | Typography | **Inter Variable**, self-hosted via `@fontsource-variable/inter` | Linear- and Notion-like typography, with no external font request. Tabular numbers for stats |
| T7 | State | **React Context + `useReducer`** in one `AppDataProvider`, with separate state and actions contexts and selector hooks (`useTasks`, `useXp` and so on) | The data is small and local. Redux or Zustand is unjustified until real-time sync exists. Action functions are stable, read the latest state through a ref, and ignore repeat clicks while an update is in flight |
| T8 | Data access | An **async service layer** (`src/services/*`) backed by a `localStorage` repository, seeded with sample data | Interactions persist across reloads now. Supabase replaces the repository in Phase 6 with the same async signatures |
| T9 | Domain logic | **Pure functions** in `src/lib/` (XP, levels, streaks, dates, and later scheduling) | Unit-testable with no UI, and reusable server-side later |
| T10 | Animations | **Tailwind transitions and CSS keyframes only**, respecting `prefers-reduced-motion` | Subtle motion is the goal, so Framer Motion is not needed |
| T11 | Charts | **Hand-built SVG and CSS bars** for the dashboard | The charts are small. Revisit a chart library in Phase 8 (reports) |
| T12 | Dates | **Native `Intl` and `Date`** plus small helpers in `src/lib/dates.js` | Avoids date-fns or dayjs until recurrence logic demands it |
| T13 | Class names | A 5-line `cn()` helper | Avoids adding `clsx` and `tailwind-merge` |
| T14 | Testing | **Vitest** + **React Testing Library** (+ `@testing-library/dom`) + **jsdom** (dev only), plus headless-browser screenshots at three breakpoints. `jest-dom` and `user-event` were left out to keep dependencies minimal | Logic is unit-tested. Key components get smoke tests. Responsive layout is visually verified |
| T15 | Linting | ESLint flat config, as shipped with the Vite React template | Catches hook-rule and unused-code mistakes. Prettier is optional and deferred |
| T16 | IDs | `crypto.randomUUID()` | Matches Supabase `uuid` primary keys |
| T17 | Backend | **None until Phase 6** (Supabase: Auth, Postgres with Row-Level Security, Storage for uploads, Edge Functions for parsing). **Exception approved 12 Dec 2026 (Phase 6a):** Supabase Auth (Google) plus two tables, `profiles` and `feedback`. **Widened the same day (Phase 6b):** a `planners` table so each account's planner syncs between devices | Per the brief. The data model is already multi-user-shaped. Accounts were pulled forward so friends can sign in and send feedback; sync followed when the user found an exam added in one browser missing in another |
| T19 | Sync | **Local-first, one JSON row per account.** Each device keeps its planner in `localStorage` and the account keeps one copy in `planners` (Row-Level Security: own row only). A sync downloads the online copy, merges item by item (`lib/plannerSync.js`: newer `updatedAt` wins, deletions remembered for 180 days, "Reset"/"Clear everything" recorded as `resetAt`), saves locally and uploads with a `revision` check, so a device never overwrites changes it hasn't seen. Runs on open, ~1.5 s after a change, on focus, when back online and every minute while visible (only a revision check when nothing changed). No new dependency | Works offline and with the existing service layer unchanged. One row keeps the SQL and Row-Level Security simple; per-table rows can come later if planners grow large. Realtime push was not needed for a personal planner |
| T18 | Accounts | **`@supabase/supabase-js`** (MIT), imported only by `services/authService.js` and only with `import()`, so it costs nothing without a Supabase project. Google sign-in uses the PKCE redirect flow. Without `VITE_SUPABASE_URL` the app runs exactly as before | The official client handles the OAuth redirect, token refresh and Row-Level Security headers; writing that by hand would be far more than 30 lines |

**Runtime requirement:** Node.js **22.22 or newer** (React Router 8 requires it).

---

## 4. Architecture

### 4.1 Layers

```
 UI (pages, widgets, ui components)
        │  hooks: useTasks(), useXp(), useHabits() …
 State  (AppDataProvider: Context + useReducer)
        │  async calls
 Services (tasksService, habitsService, xpService …)
        │
 Repository: localStorage, kept in sync with the account's copy in Supabase (syncService)

 lib/ (pure domain logic: XP, levels, streaks, dates, scheduling), used by every layer above
```

Rules:
- Components never touch `localStorage` (or, later, Supabase) directly. They go through hooks, then services.
- Domain rules (XP amounts, level curve, streak maths) live only in `src/lib/`.

**Accounts (Phase 6a).** `AccountProvider` and `AccountGate` sit above `AppDataProvider`:

```
Toast → AccountProvider → AccountGate → AppDataProvider → AppRouter
          │ authService (Supabase Auth, lazy)      ↑ opens only when signed in and set up
          │ accountService (profiles, feedback)
          ├ storage.selectStorageAccount(id): planner kept per account under satsops:v1:<id>
          └ syncService.startSync(id): keeps that planner and the account's `planners` row the same
```

**Sync (Phase 6b).** `openWorkspace` starts the sync before the app opens: on a device with no planner it brings the account's copy (no setup form); with one, it waits up to 2 s for the first sync. After that, `updateDb` stamps each change and notes deletions (`recordChanges`), `syncService` uploads about 1.5 s later and pulls on focus, visibility, `online` and every minute. When a sync changes the local copy, `AppDataProvider` reloads it (`watchPlannerChanges`, which also catches changes from another tab). `cloudPlannerService` is the only module that reads or writes `planners`.

The gate shows the sign-in screen, then the setup screen the first time, then the app. The router is created only after the gate opens, so it starts from the cleaned address (Supabase's `?code=` removed).

### 4.2 Folder structure (as built)

```
satsops/
├── index.html                    # Theme script prevents a light/dark flash; link-preview tags
├── package.json                  # Node ≥ 22.22
├── vite.config.js                # Vite + React + Tailwind + Vitest config
├── eslint.config.js
├── CLAUDE.md · PROJECT_CONTEXT.md · README.md
├── .github/workflows/deploy.yml  # Lint + test + build, then publish to GitHub Pages
├── docs/screenshots/             # Older reference screenshots (the README uses docs/play/)
├── docs/brand/                   # The logo (the user's design): satsops-mark.png and satsops-logo.png, the masters every icon is drawn from
├── docs/accounts-setup.md        # Supabase + Google sign-in setup, step by step
├── docs/reminders-setup.md       # Turning on reminders: schema.sql again + the send-reminders function
├── supabase/schema.sql           # profiles, feedback, planners, push_subscriptions and reminders, their
│                                 # Row-Level Security and functions, and the every-minute reminders job
├── supabase/functions/send-reminders/  # Edge Function: sends due reminders as Web Push (no libraries)
├── public/
│   ├── favicon.png               # The logo's mark, 64 px (browser tab, public pages)
│   ├── icons/                    # Installed-app icons (192, 512, maskable 512, Apple 180, monochrome 512),
│   │                             # badge-96.png (the notification's status-bar icon), from docs/brand/
│   ├── sw.js                     # Service worker: shows reminders and opens the right page; never caches
│   ├── og-image.png              # 1200×630 link-preview card (WhatsApp, LinkedIn …)
│   ├── privacy.html              # Privacy policy (static; Google needs it to publish the sign-in)
│   ├── samples/                  # exam-email.png ("Try a sample email") and
│   │                             # mba-timetable.xlsx ("Try a sample timetable")
│   └── ocr/                      # OCR worker, WASM core and English data (copied by
│                                 # scripts/copy-ocr-assets.mjs before dev/build; git-ignored)
├── scripts/copy-ocr-assets.mjs
└── src/
    ├── main.jsx                  # Providers: Toast → Account → AccountGate → AppData → AppRouter
    ├── AppRouter.jsx             # Creates the browser router once the account gate opens
    ├── routes.jsx                # Route tree (shared by app and tests)
    ├── index.css                 # Tailwind, theme tokens, keyframes
    ├── app.test.jsx              # Integration tests (routing + interactions)
    ├── config/navigation.js      # Nav items + planned-feature copy per page
    ├── config/supabase.js        # Supabase URL, publishable key and app version from env
    ├── components/
    │   ├── layout/               # AppShell, SkyBackdrop, Sidebar, NavItemLink, MobileTopBar, MobileDrawer,
    │   │                         # SidebarUserCard, ThemeToggle, PageHeader, BrandMark, AppStatusScreen,
    │   │                         # SplashScreen
    │   ├── feedback/             # FeedbackButton (sidebar), FeedbackDialog, RatingInput
    │   ├── ui/                   # Button, IconButton, Card, CardLink, Badge, ProgressBar,
    │   │                         # SegmentedControl, MenuButton, Avatar, EmptyState, Switch,
    │   │                         # Dialog, ConfirmDialog, FormControls (Field, TextInput, TextArea,
    │   │                         # SelectInput), formStyles.js, buttonStyles.js, toast/
    │   ├── gamification/         # LevelBadge, XpBar, AchievementTile, achievementIcons
    │   ├── tasks/                # TaskRow, TaskDialog, TaskCheckbox, PriorityFlag, PriorityPicker
    │   ├── shopping/             # Cart Compass: ShoppingItemRow, ShoppingItemDialog, BoughtCheckbox, SpendSplit …
    │   ├── expenses/             # Burn Rate: QuickExpenseForm, ExpenseRow, ExpenseDialog, SpendTotals,
    │   │                         # TopSpends, BiggestBurn, spendText.js (page and dashboard card)
    │   ├── timetable/            # EventDialog, FixedEventDialog, DayPicker, NowMarker, timetableStyles,
    │   │                         # calendarStyles (shared by Fixed Timetable, My Schedule and the dashboard)
    │   └── capture/              # AddMenu (type it in, from a photo, from a file), CaptureDialog,
    │                             # CapturePicker, CaptureReading, CaptureReview, ReviewItem,
    │                             # ClassReviewItem, ImportStatusBadge, captureDrafts
    ├── features/
    │   ├── dashboard/            # DashboardPage, useDashboardData, dashboardTabs.js, useDashboardTab,
    │   │                         # components/ (TodayHero, SkyScene, ActivityRings, LevelStrip, DashboardTabs,
    │   │                         # YourDayCard, HabitsCard, CartCompassCard, ThisWeekCard, BurnRateCard)
    │   ├── tasks/                # TasksPage, components/TaskFilters
    │   ├── schedule/             # SchedulePage, useCalendarNavigation (URL state),
    │   │                         # useCalendarShortcuts, useCalendarData, components/ (toolbar,
    │   │                         # week strip, day agenda, summary, week grid, week list, month grid)
    │   ├── timetable/            # TimetablePage, components/ (EventsList, WeeklyTimetable)
    │   ├── shopping/             # ShoppingPage (Cart Compass), components/ (ToBuyView, ShoppedView …)
    │   ├── expenses/             # ExpensesPage (Burn Rate), components/ (MonthSwitcher, TopSpendsCard, SpendHistory)
    │   ├── settings/             # SettingsPage (account card, sync row with Sync now, sign out, clear everything),
    │   │                         # SettingRow, RemindersCard
    │   ├── account/              # AccountGate, SignInScreen, OnboardingScreen, components/
    │   │                         # (AccountScreenLayout, GoogleLogo, PlannerPreview)
    │   └── shared/               # PlannedPage, NotFoundPage, RouteErrorPage
    ├── state/                    # AppDataProvider, appReducer, appDataContext, AccountProvider,
    │                             # accountContext, hooks, useThemeClass, useReminders
    ├── services/                 # storage (localStorage), entity, appData (+ migrations), tasks,
    │                             # timetable, habits, xp, profile, ocrService (tesseract.js, lazy),
    │                             # documentService (picks a reader per file; pdfjs-dist, lazy),
    │                             # authService (Supabase Auth, lazy), accountService (profiles, feedback),
    │                             # cloudPlannerService (planners row), syncService (keeps both copies the same),
    │                             # shoppingService, expensesService, pushService (this device's
    │                             # notifications), reminderService (uploads the reminder list)
    ├── data/seed.js (+ test)     # Realistic sample data, generated relative to today
    ├── hooks/                    # useNow, usePageTitle, useMediaQuery, useSwipe
    ├── lib/                      # Pure logic + tests: gamification, streaks, dates, tasks,
    │                             # schedule, calendar, dashboard, sky, timetable, capture, goals,
    │                             # achievements, cn;
    │                             # file readers (csv, zip, officeXml, xlsx, docx, pdfLayout),
    │                             # timetableImport, importDiff, ruledLines, imageInk, tableGrid;
    │                             # account, feedback, plannerSync, syncStatus; money, shopping, expenses;
    │                             # reminders
    └── test/                     # setup.js, renderApp.jsx, fakeToday.js, addMenu.js, dashboard.js, fixtures/
```

**Why feature folders?** Each navigation item grows into its own set of components, hooks and logic. Grouping by feature keeps that code together and makes it easy to remove or replace a feature. Anything used by two or more features moves up to `components/` or `lib/`.

---

## 5. Design system (proposed)

| Token | Choice |
|---|---|
| Typeface | Inter Variable. Sizes 12 / 13 / 14 / 16 / 20 / 24 / 30. Tight tracking on headings |
| Neutrals | The zinc scale. Surfaces separated by 1px borders rather than heavy shadows |
| Primary accent | Indigo (`indigo-500`/`600`), used for focus, active navigation and primary buttons |
| XP accent | Amber/gold, used **only** for XP, levels and achievements |
| Semantic | Emerald for success and habits, rose for danger and P1, **orange** for P2 (amber is reserved for XP), sky for P3, zinc for P4 |
| Radius | 8px for controls, 12px for cards |
| Motion | 150–200ms ease-out. A subtle lift on card hover, an animated XP bar fill and a slide-in toast |
| Themes | Light (default) and dark, using CSS variables and a `.dark` class on `<html>` |
| Layout | A 248px sidebar on desktop (≥1024px), a 72px icon rail with tooltips on tablet (768–1023px) and a top bar with a slide-over drawer on mobile (<768px). The content area is capped at 1240px |
| Accessibility | Visible focus rings, AA contrast, icon buttons with `aria-label`, and full keyboard navigation |

---

## 6. Gamification model (proposed)

**XP awards** (constants in `src/lib/gamification.js`):

| Action | XP |
|---|---|
| Complete a P1 (urgent) task | 40 |
| Complete a P2 (high) task | 25 |
| Complete a P3 (medium) task | 15 |
| Complete a P4 (low) task | 10 |
| Habit check-in | 10 |
| 7-day streak milestone | +50 |
| 30-day streak milestone | +200 |
| Goal milestone reached | 75 |
| Goal completed | 250 |

**Level curve:** reaching the next level from level *L* takes `100 + 50 × (L − 1)` XP. So level 2 needs 100 XP in total, level 5 needs 700 and level 10 needs 2,700. At about 120 XP a day, an active user reaches level 10 in about three weeks and level 20 in about three months.

**Rank titles (Ops-themed, not childish):**

| Levels | Rank |
|---|---|
| 1–4 | Initiate |
| 5–9 | Operator |
| 10–14 | Specialist |
| 15–19 | Strategist |
| 20–29 | Architect |
| 30+ | Commander |

**Starter achievements:**
- First Light: complete your first task.
- Clean Slate: finish every task planned for a day.
- Seven Strong: keep a 7-day habit streak.
- Deep Work: log 4 focus hours in a day.
- Early Operator: complete a task before 8 a.m.
- Milestone Maker: reach your first goal milestone.

---

## 7. Roadmap

| Phase | Scope | Status |
|---|---|---|
| **0** | Requirements analysis, architecture, conventions | ✅ Approved |
| **1** | Scaffold, design tokens, app shell and navigation, dashboard with sample data (interactive task and habit completion with XP), responsive layout, light and dark themes, tests | ✅ Done |
| **2** | Tasks (create, edit, delete, prioritise, filter), **Add from photo (Smart Capture v1)**, one-off dated events such as exams, and Fixed Timetable (manual weekly entry) | ✅ Done |
| **3** | **My Schedule and file import:** calendar with day, week and month views and a mobile agenda; free time; Plan my day; export to phone calendars and a shareable week card; **Add from file** (PDF, Excel/CSV, Word, images), where re-importing an updated file updates the schedule | 🚧 In progress. 3a (calendar) done 11 Dec 2026; 3b (Add menu and Add from a file) done 12 Dec 2026; 3c step 1 (simpler dashboard and sky) done 12 Dec 2026; step 2 (Plan my day) next |
| 4 | Habit Tracker (streaks, heatmap) and Goals (milestones, linked tasks and habits) | Planned |
| 5 | Full gamification: achievement engine, Achievements page, level-up moments | Planned |
| 6 | Supabase: auth, multi-user, onboarding by occupation, Postgres + RLS, data migration | 🚧 **6a pulled forward** 12 Dec 2026: Google sign-in, setup screen, feedback (live and confirmed on a phone). **6b** 12 Dec 2026: planner sync between devices (live; the user's two-browser check is not passing yet, being diagnosed). Profile editing still planned |
| 7 | Smart Capture v2: AI extraction via a server function for messy photos, scans and handwriting, behind the same review step (file import itself moved to Phase 3) | Planned |
| 8 | Notifications (in-app, then browser push) and weekly productivity reports | 🚧 **Reminders pulled forward** 21 Dec 2026 (browser push before exams, events, meetings and classes; see §8). Weekly reports still planned |
| 9 | Apps: installable web app (PWA, works offline), later App Store and Play Store builds from the same code (Capacitor) | Future. Deferred by the user on 11 Dec 2026 to focus on features |

**Added outside the phases:** **Cart Compass**, a shopping list by priority (requested 19 Dec 2026, built the same day; see §8). A monthly budget was offered and deferred by the user ("no need as of now").

### Phase 2 addition: Smart Capture v1 (add from a photo), as built

Requested on 11 Dec 2026. From **Add from photo** (on the Dashboard, Tasks and Timetable pages), the user can upload a photo or screenshot, for example an email saying there is an exam on a given date. SatsOps reads it and fills in the task, and nothing is saved until the user reviews and confirms it.

| Step | How it works in Phase 2 (no backend) |
|---|---|
| 1. Upload | Choose, drop or paste an image (JPG, PNG, WebP, AVIF, GIF or BMP, and HEIC where the browser can open it, as Safari does; up to 60 MB), or take a photo on mobile. **Try a sample email** loads a bundled example. The photo is copied into memory as soon as it is chosen (`documentService.loadPhoto`), so a phone changing or moving the original can't break the read or Try again. A photo that can't be opened gets the reason and what to do (`lib/photoFile.js`: HEIC, empty, not a picture, damaged, too large, or the phone refused it) |
| 2. Read text | **In-browser OCR** with `tesseract.js`. The English language data is self-hosted, so the image never leaves the device. The first scan downloads about 7 MB (worker, WASM core, 2.9 MB language data) once; the language data is then cached in IndexedDB. A clear screenshot takes 1–2 seconds |
| 3. Understand | A rule-based extractor in `src/lib/capture.js`. It finds dates (`18 Dec 2026`, `18th December`, `18/12/2026` read as **DD/MM**, `tomorrow`, `next Friday`), times and ranges (`10 am`, `14:30–17:30`), locations (`Hall B`, `Room 204`), and the item type from keywords (exam, test, quiz or viva → exam; submit, due or deadline → task; meeting, interview or seminar → event). It reads email headers (`Sent:`, `Date:`) as the reference for relative dates, and suggests a title (`Corporate Finance end-term exam`, `Submit project report`), priority and category |
| 4. Review | One editable card per item, each with a tick box and an Exam/Event/Task switch. Uncertain fields (year assumed, ambiguous DD/MM, relative date, date in the past, exam with no time) carry a note until edited. The source sentence and the full OCR text are shown |
| 5. Save | Exams and events become one-off events (shown on the Timetable, the dashboard timeline and "Coming up"); deadlines become tasks. Exams can add 1-hour revision tasks 5, 3 and 1 days before (on by default), linked to the exam |

**Known limits of v1:** OCR is very accurate on screenshots of digital text and weaker on angled photos of paper. Rules catch common phrasings but not every one, which is why the review step is mandatory. Phase 7 can swap OCR and extraction for an AI model behind the same `recognizeImage(file)` → `extractItems(text)` steps, so the UI does not change.

**Dependency (approved with Phase 2):** `tesseract.js` 7, loaded lazily so it costs nothing until the first scan, plus `@tesseract.js-data/eng` (dev only, source of the language file). The date and detail parser is written in-house (`src/lib/capture.js`, 32 unit tests) instead of adding `chrono-node`, which defaults to US month/day dates.

### Phase 3 plan (approved 11 Dec 2026)

Requested by the user: file uploads that create **and update** the schedule, a calendar view, and a more attractive, easier-to-use schedule aimed at Gen Z users. The original Phase 3 (free time and daily schedule generation) stays. Built in three steps; each is tested, pushed and live before the next starts.

**3a. My Schedule calendar** ✅ built 11 Dec 2026 (see §8)
- **Views:** Day (timeline), Week (7-day time grid on desktop and tablet), Month (grid with coloured markers for exams, events, deadlines and classes) and, on phones, a **swipeable week strip with the day's agenda** below it.
- **Content:** classes, exams and events, task due dates and planned task blocks, colour-coded by category, with "Now" and countdowns ("Exam in 3 days").
- **Free time:** gaps between commitments shown inline ("1h 30m free"), with 10-minute buffers.
- **Easy to use:** Today button, previous and next, swipe on mobile, keyboard shortcuts on desktop (T, arrows, D/W/M). Tap any item to edit it with the existing dialogs.
- **Look:** bold category colours on clean surfaces, smooth view transitions, strong dark mode. Premium, not childish: no emoji or confetti (see §5).

**3b. Add menu and Add from a file** ✅ built 12 Dec 2026 (see §8). Widened at the user's request: every way of adding (type it in, photo, file) sits behind one **Add** menu on the Dashboard, My Schedule, Tasks and Fixed Timetable.
| File | How it is read (in the browser, nothing uploaded) |
|---|---|
| Images | Existing OCR |
| PDF | Text PDFs: text and table positions via **PDF.js** (`pdfjs-dist`, Mozilla, Apache-2.0, loaded only when a PDF is opened). Scanned PDFs: pages rendered and read with the existing OCR |
| Excel (.xlsx), CSV | In-house readers (CSV parser, and a small .xlsx reader using the browser's built-in unzip). No spreadsheet library: the npm SheetJS build is outdated |
| Word (.docx) | Text and tables, with the same in-house reader |

- **Two kinds of content are recognised:** a **weekly timetable** (days across, times down, or the reverse; or a list with Day / Time / Subject / Room columns), which becomes recurring classes; and **dated items** (exam schedules, notices, deadlines), which become exams, events and tasks through the existing extractor.
- **Updating by re-importing:** imported classes remember which file they came from. Uploading a newer version shows a **change review**: New, Changed (for example "moved from Tue 9:00 to Wed 11:00"), Unchanged and Removed, each with a tick box. Nothing changes until confirmed.
- **Data:** schema v3 adds `source` (`manual`, `photo`, `file`) and `sourceFile` to tasks, events and fixed events, with a migration.

**3c. Dashboard, Plan my day, export and share** (approved 12 Dec 2026). The user added a decluttered dashboard that shows progress at a glance and a more eye-catching background. Three steps, each tested, pushed and live before the next; no new packages and no data changes.
1. **Simpler dashboard and a time-of-day sky** ✅ built 12 Dec 2026 (see §8). Nine blocks become four: Today (greeting, activity rings, level and XP, streak, latest badge, Add), Your day (one time-ordered list with Now/Next), Habits beside Coming up, and This week (XP, stats, top goals). The Goals and Achievements cards leave the dashboard; the latest badge becomes a small link. A soft sky behind the top of every page follows the real time (dawn, day, dusk, night), in pure CSS.
2. **Plan my day:** fits open tasks into free time by urgency (overdue, due date, priority) and size, respecting your day start and end. A preview you can accept, regenerate, or adjust (move or remove a block); nothing is saved until you accept. Opened from the dashboard's Today card and from My Schedule.
3. **Export and share:** download your schedule as an `.ics` file for Google Calendar or Apple Calendar (classes repeat weekly; exams, events and planned tasks), and a clean "My week" story image drawn in-house on a canvas, shared with the phone's share sheet where available.

**New dependency to approve:** `pdfjs-dist` only. Everything else is in-house, following the dependency policy.

### Phase 6a: accounts and feedback (approved 12 Dec 2026), as built

Requested by the user before 3c: a link to share with friends that asks them to sign in with Google, collects a few details and creates their own account, plus a way for them to send feedback.

| Part | How it works |
|---|---|
| Sign-in | **Continue with Google** through Supabase Auth (free plan), PKCE redirect flow. Sign-in returns to the page the link pointed to. Cancelled or failed sign-ins show a plain message and a retry |
| Setup screen | Shown the first time: name (filled in from Google), what you do (student, professional, freelancer, other), course or role, when your day starts and ends. Every account starts with an empty planner at level 1 (since 19 Dec 2026; the choices to start with the sample week or this browser's older planner were removed) |
| Storage | The profile goes to the `profiles` table. Each account's planner is kept on the device under its own key (`satsops:v1:<id>`), so two people on one laptop don't see each other's tasks. Cloud sync comes later in Phase 6 |
| Feedback | **Send feedback** in the sidebar and in Settings: a 1–5 rating and an optional comment, sent with the page, device type and app version to the `feedback` table |
| Settings | Account card with Sign out; **Clear everything** empties the planner but keeps the profile and theme |
| Security | Row-Level Security: people read and change only their own profile and can send feedback but not read it. Only the publishable key ships in the page; the `service_role` key and Google client secret never touch the repository |
| Link preview | Open Graph tags and a 1200×630 card, so the link shows a proper preview on WhatsApp and LinkedIn |
| Privacy policy | A static page, `public/privacy.html`, linked from the sign-in screen. Google requires a home page and privacy policy link before the sign-in can be published to everyone |
| Without Supabase | With no `VITE_SUPABASE_URL`, nothing changes: no sign-in, sample data, no feedback button, and the Supabase code is never downloaded |

**Dependency approved:** `@supabase/supabase-js` (MIT), loaded lazily in its own chunk.

### Phase 6b definition of done
- ✅ Lint, 434 tests and the build pass.
- ✅ Unit tests for the merge (newer edit wins, deletions, resets, clocks that are behind, every device ending identical), the change recorder, the sync service against an in-memory online copy (first sync, combining, conflicts, offline, missing table, newer app, stopping), and integration tests for the account flow and the Settings sync row.
- ✅ Checked in Chromium with the real Supabase library against a stand-in project shared by two browser profiles, from `/SatsOps/`: the reported bug (an exam added in one browser) reaches the other; adding, deleting, offline changes, Clear everything and the theme follow; a missing table leaves the app working; no console errors or horizontal overflow at 390, 820 and 1440px, light and dark.
- ⏳ Live check on the user's browsers (12 Dec 2026): the first SQL run hadn't taken effect (Settings showed "Not switched on": Supabase had no `planners` table). After running the planners SQL again, the user reports Settings shows "Synced". Waiting for confirmation that the exam added in one browser now appears in the other. Also fixed on the way: a browser that opened before the table existed stopped retrying until reloaded.

### Phase 3c step 1 definition of done (all met ✅)
- ✅ Lint, 331 tests and the build pass.
- ✅ Unit tests for the day plan (earlier, ahead and any time; Now and Next; ordering), today's progress, the week summary and the sky periods; integration tests for the rings, Your day (folds, Now/Next, ticking, editing), habit check-in, Coming up, This week and the sky.
- ✅ Checked in Chromium at 390, 820 and 1440px in light and dark themes, at dawn, day, dusk and night, with no console errors and no horizontal overflow. The desktop page is about a third shorter and the phone page about 40% shorter.
- ✅ The user signed off the screenshots before it went live.

### Phase 6a definition of done (all met ✅)
- ✅ Lint, 299 tests and the build pass.
- ✅ Sign-in, the setup screen (all three ways to start), returning visits, sign-out, Clear everything and feedback have integration tests, with the Supabase services mocked.
- ✅ The whole flow works end to end in Chromium against a stubbed Supabase, from the `/SatsOps/` sub-path, at 390, 820 and 1440px in light and dark themes, with no console errors and no horizontal overflow. The requests sent (PKCE token exchange, profile upsert, feedback insert, sign-out) were checked.
- ✅ A build without Supabase settings behaves exactly as before and loads no Supabase code.
- ✅ The Supabase project and Google client exist (`docs/accounts-setup.md`) and the Project URL and publishable key are in the deploy settings (12 Dec 2026).
- ✅ Real Google sign-in checked by the user on a phone from the live link (12 Dec 2026).

### Phase 3b definition of done (all met ✅)
- Lint, 258 tests and the build pass.
- The Dashboard, My Schedule, Tasks and Fixed Timetable each have one Add menu: Task, Exam or event, Class, From a photo and From a file, as that page needs. The menu works with a mouse, a touchscreen and a keyboard.
- A timetable as a text PDF, scanned PDF, photo, Excel, Word or CSV file becomes weekly classes; exam dates in the same file become exams with revision tasks.
- Re-uploading a newer version marks each item New, Changed (with what it was), Already saved or Not in this upload. Nothing is saved until you confirm, and you can untick or edit any item first.
- Moving an exam moves its open revision tasks with it.
- Verified in Chromium at 390, 820 and 1440px in light and dark themes with real PDF.js and OCR, also from the `/SatsOps/` sub-path, with no console errors and no horizontal overflow.

### Phase 3a definition of done (all met ✅)
- Lint, 198 tests and the build pass.
- My Schedule shows day, week and month views. Phones get a week strip and agenda; tablets and desktops get a 7-day time grid.
- Free time appears between commitments with 10-minute buffers, from now on for today and never for past days.
- Today, previous, next, swipe and the T, ←, →, D, W and M shortcuts all work. The view and date are kept in the URL.
- Tapping a class, exam, event or task opens its editor; ticking a task block awards XP.
- Verified in Chromium at 390, 820 and 1440px in light and dark themes, with no console errors and no horizontal overflow.

### Phase 2 definition of done (all met ✅)
- Lint, 155 tests and the build pass.
- Tasks can be created, edited, deleted, prioritised and filtered. Deleting a completed task removes its XP.
- A photo of an email produces reviewed exams, events and tasks; nothing is saved before confirmation.
- Recurring classes and one-off exams can be added, edited and removed; exams appear on the dashboard.
- Verified in Chromium at 390, 820 and 1440px in light and dark themes, with real OCR on the sample image.

### Phase 1 definition of done (all met ✅)
- `npm run dev`, `npm run build`, `npm run lint` and `npm test` all pass.
- Every sidebar item routes to a page. Pages not yet built show an honest "coming in Phase N" state with **no dead buttons**.
- On the dashboard, ticking a task or habit updates XP, the level bar and today's progress. Un-ticking reverses it. The state survives a reload.
- Settings has two working controls: a theme toggle and "Reset sample data".
- Screenshots have been verified at 390px, 820px and 1440px widths.

---

## 8. Completed features

### Phase 1: foundation and dashboard (11 Dec 2026)
- **Project setup:** Vite 8, React 19, Tailwind 4, React Router 8, lucide-react, Inter Variable. ESLint and Vitest are configured.
- **Design system:** semantic light and dark tokens, a brand (indigo) and XP (gold) palette, and motion keyframes that respect reduced-motion settings.
- **App shell:** a responsive sidebar, icon rail and mobile drawer (closes on Escape, backdrop click or navigation, and locks page scroll), a skip link, and a level and XP summary in the sidebar and mobile top bar.
- **Navigation:** all 8 sections are routed. Planned sections show what is coming and in which phase, with no dead controls. There is also a 404 page and a route error page.
- **Dashboard widgets:**
  - Greeting with a live summary of the day.
  - Level card: level badge, rank, XP bar, XP earned today, next rank.
  - Stat tiles: tasks done, habits today, focus time left.
  - Today's tasks: checkbox completion, priority, overdue flag, XP per task, "Coming up" list.
  - Today's schedule: fixed and planned blocks, a "Now" highlight and a current-time line.
  - Habits: one-tap check-in, streaks, last 7 days, streak-bonus preview.
  - XP this week: bar chart with the change against last week.
  - Goals: milestone progress and the next milestone.
  - Achievements: unlocked and locked badges.
- **Gamification:** an append-only XP ledger. Completing a task or habit awards XP, and undoing it reverses the exact amount. Reaching a 7- or 30-day streak adds a bonus. Toasts show XP gained, and a level-up toast announces a rank change.
- **Settings:** a Light/Dark/System theme switch (saved, with no flash on load), a read-only profile, and "Reset sample data" with a confirmation step.
- **Persistence:** everything is saved to `localStorage` (`satsops:v1`) through the async service layer.
- **Sample data:** a second-year MBA student with a weekly timetable, 8 tasks for today, 13 days of history, 4 habits, 3 goals and 4 unlocked achievements. The user starts at Level 9 (Operator) with 385/500 XP, so completing today's tasks triggers a level-up.
- **Quality checks:**
  - 72 automated tests: unit tests for all domain logic, sample-data invariants, and integration tests for routing, XP and its reversal, streak bonus, level-up, persistence, theme and reset.
  - Lint is clean. Production build: about 126 KB of gzipped JS.
  - Verified in Chromium at 390, 820 and 1440px in light and dark themes, with no console errors and no horizontal overflow on mobile.

### Phase 2: tasks, timetable and Add from photo (11 Dec 2026)
- **Tasks page:** tasks grouped as Overdue, Today, Tomorrow, Next 7 days, Later, No due date and Completed. Search (title and notes), status (Open/Completed/All), priority and category filters, with an empty state that resets them.
- **Task dialog** (shared by Dashboard and Tasks): title, P1–P4 picker, due date, time needed, category (suggestions from existing ones), notes, inline validation, and delete with a warning showing the XP that will be removed.
- **Add from photo (Smart Capture v1):** pick, drop or paste an image; OCR runs in the browser with progress and Cancel; a review step with one editable card per item; optional revision tasks for exams; a toast summarising what was added. Items from photos are marked "Photo"/"From photo".
- **Fixed Timetable page:** "Exams and events" with date tiles, Exam/Event badges, countdowns and past events behind a toggle; a weekly grid (7 columns on desktop, a day list on smaller screens) with today highlighted; dialogs to add, edit and remove classes (day toggles, times, location, type) and exams/events (optional times = all day).
- **Dashboard:** "Add from photo" and "Add task" in the header; tasks editable from Today's tasks; exams and events on Today's schedule; the greeting counts today's exams; "Coming up" lists exams and events first, then tasks.
- **Data:** schema v2 adds `events`, with a migration from v1. Data from a newer version is never overwritten; the app shows an error with Reload instead.
- **Quality checks:** 155 tests (unit tests for tasks, timetable, capture, schedule and migrations; integration tests for every Phase 2 flow with OCR mocked). Lint is clean. Main bundle 148 KB gzipped; OCR code loads only on first use.

### Phase 3a: My Schedule calendar (11 Dec 2026)
- **Views:** Day, Week and Month, switched with a segmented control (arrow keys move it) or D, W and M. Phones open on the day, tablets and desktops on the week. The view and date live in the URL (`/schedule?view=week&date=2026-12-14`), so refresh and shared links keep your place.
- **Day:** a swipeable week strip with coloured dots (classes, exams, events, tasks due); the day's agenda with all-day events, tasks due without a planned time, and a timeline of classes, exams, events and planned task blocks. Free time shows inline ("1h 55m free") with 10-minute buffers, a "Now" line and badge mark the present, and task blocks can be ticked off for XP.
- **At a glance panel:** classes, exams, events, open tasks, focus time and free time for the day, the next exam with a countdown, and the keyboard shortcuts on devices with a mouse.
- **Week:** a 7-day time grid from 768px with side-by-side lanes for overlaps, an all-day row (events and "N due" chips), a current-time line, and day headers that open the day. Phones get a stacked list of days instead.
- **Month:** whole weeks with event chips and class and due counts (dots on phones) plus a legend; selecting a date shows its agenda alongside, with "Open day".
- **Navigation:** Today, previous and next; swipe left and right on phones; T, ← and → on keyboards (ignored while typing, in dialogs or with modifier keys). Quick repeated moves build on each other even before the URL catches up.
- **Editing:** tapping any item opens the existing dialog for it (class, exam or event, task). "Add task" and "Add exam or event" default to the selected date.
- **Shared code:** the event and class dialogs, the now-line and the category colours moved to `components/timetable/`; pure calendar logic (ranges, agenda, free slots, lanes, labels) lives in `lib/calendar.js`.
- **Quality checks:** 198 tests (unit tests for the calendar logic; integration tests for every view, URL state, shortcuts, swipe, editing and XP, plus the desktop week grid). Tests now always get the phone layout: newer jsdom has its own `matchMedia`, which measured a 1024px window. Lint is clean. Main bundle 156 KB gzipped.

### Phase 3b: Add menu and Add from a file (12 Dec 2026)
- **One Add menu** (`components/capture/AddMenu.jsx`, built on a new generic `ui/MenuButton`) replaces the separate buttons on the Dashboard, My Schedule, Tasks and Fixed Timetable. "Type it in" opens the existing task, exam or event, and class dialogs; "Bring it in" offers From a photo and From a file. Arrow keys, Home, End, Escape and Tab work as in a native menu.
- **Add from a file** reads, in the browser with nothing uploaded:
  - PDF: text PDFs through PDF.js (`pdfjs-dist`, loaded only when a PDF is opened), keeping word positions so tables survive; scanned pages are rendered and read with OCR. Up to 20 pages; password-protected files get a clear message.
  - Excel (`.xlsx`, `.xlsm`), Word (`.docx`), CSV, TSV and text, through in-house readers (`lib/zip.js` uses the browser's built-in unzip). Old `.xls` and `.doc`, PowerPoint, Numbers and Pages files get a specific "save it as…" message. HEIC photos are tried, since Safari opens them; elsewhere the reader explains what to do.
  - Photos: the existing OCR, now also reading table layouts. Table borders are erased before reading (`lib/ruledLines.js`), which fixed photos of timetable grids losing their header and lunch rows.
- **Timetable recognition** (`lib/timetableImport.js`): grids with days across or down, lists with Day / Time / Subject / Room columns, and lines such as "Mon–Fri 9:00–10:30 Stand-up". It understands day ranges ("Tue & Thu", "weekdays"), most time formats ("9.00–10.30", "0900–1030 hrs", "11–1"), rooms in a cell, breaks and back-to-back slots. Dated items in the same file still go through the Phase 2 extractor.
- **Re-uploads** (`lib/importDiff.js`): each item is New, Changed (shown with "Was: …"), Already saved or Not in this upload. "Compare with" picks the earlier file automatically by name ("Timetable v2 (revised).docx" matches "timetable.xlsx"), and removals are only proposed against that file. Days the new file doesn't cover are left alone. A moved exam takes its open revision tasks with it.
- **Review step:** weekly classes and dated items in separate sections, already-saved items folded away, each class editable (title, days, times, location, type), and "Show what we read" for the raw text. The save button says what will happen ("Add 4 items", "Save 6 changes").
- **Where items came from:** tasks, exams, events and classes now record `source` (manual, photo or file) and the file name, shown as "Photo" or "File" badges. Schema v3, with a migration from v2.
- **Samples:** "Try a sample timetable" (`public/samples/mba-timetable.xlsx`) next to "Try a sample email".
- **Quality checks:** 258 tests (unit tests for every reader, timetable recognition and the comparison; integration tests for the Add menu, photo and file imports, a re-upload with changes and removals, and unreadable files). Checked in Chromium with a text PDF, a scanned PDF, a timetable photo and the sample Excel, Word and CSV files, also under `/SatsOps/`. PDF.js loads in its own chunk (444 KB) only when needed; the main bundle is 172 KB gzipped.
- **Photos of tables read cell by cell (fix, 12 Dec 2026, reported by the user):** a photo of an exam date sheet came out jumbled: a subject that wrapped onto two lines joined the next row, "------" read as words, and the sheet's issue date became an item. Now `ocrService.recognizeTable` finds the table's ruled lines (`lib/tableGrid.js`), cuts out each cell, scales it to a size OCR reads well and stacks the cells on one sheet, so one OCR pass reads every cell and nothing runs into a neighbour. "------" cells count as empty. Before that, `lib/imageInk.js` judges ink against the paper around it (so shadows don't hide the table), levels a tilted photo (up to 6°) and evens out the lighting. Photos without a ruled table are read as before. Scanned PDF pages use the same path.
  - **Exam grids** (`readExamGrid` in `lib/timetableImport.js`): dates down the side and exam slots across become one exam per filled cell, timed by the slot's column heading ("11:30 am to 1:30 pm"), a time column or the cell itself. Course codes and footnote marks are dropped, capitals become title case, two subjects in one slot (electives) become two exams, and the title gets the sheet's label ("final exam"). A date cell repairs OCR slips ("S January" → 5 January, "Decmber"); if a row's date still can't be read, or its weekday doesn't match, the exam is flagged for checking instead of guessed. A table with one exam per row (a Subject column) still goes through the Phase 2 extractor.
  - Checked in Chromium on the user's photo (all 25 exams with the right dates and times in about 6 seconds), on versions of it tilted 1° and 2.5°, shadowed, sharper and as a scanned PDF (the same 25 each time), on a ruled weekly timetable (6 classes with rooms) and on the sample email (unchanged). Tests use a made-up date sheet (`test/fixtures/examGrid.js`); the user's own timetable is not stored in the repository. 376 tests.
- **After an update (fix, 12 Dec 2026, reported by the user):** a page opened before a deploy asked for the photo reader's old code file, which the deploy had renamed, and showed "Failed to fetch dynamically imported module". `isOutdatedAppError` (`lib/appUpdate.js`) recognises this in Chrome, Safari and Firefox; the dialog now says SatsOps was updated and offers **Reload page**. After any failed read the photo stays in the upload box with **Try again**. 351 tests; reproduced and checked in Chromium by blocking the reader's file.

### Phase 3c step 1: simpler dashboard and a time-of-day sky (12 Dec 2026)
- **Four blocks instead of nine,** most important first:
  - **Today** (`TodayHero`): a glass card with the date, greeting and a one-line summary, the Add menu, two activity rings (`ActivityRings`: tasks and habits done today, with a legend and the best streak) and a strip along the bottom (`LevelStrip`) with level, rank, XP bar, XP earned today and a link to the latest badge.
  - **Your day** (`YourDayCard`): classes, exams, events and planned task blocks in time order. What's on now is highlighted ("Now · until 10:30 am") and the next open item is flagged ("Next · in 35m"). Finished classes fold under "Earlier today"; the first four items show, then "Show N more items today". Below, "Any time today": tasks due today or overdue, or planned earlier and still open, open ones first and done ones last. Tasks can be ticked and edited in place.
  - **Habits** (`HabitsCard`): one-tap check-in buttons with streak and XP (including the streak bonus), two across when there is room (container query).
  - **Coming up** (`ComingUpCard`): exams, events and deadlines in the next 7 days. (Removed 19 Dec 2026 at the user's request, see "Home screen tabs".)
  - **This week** (`ThisWeekCard`): XP for the last 7 days with the change on the week before, a bar chart, four stats (tasks finished, habit check-ins, best streak, daily average) and the top three goals.
  - On desktops Habits and Coming up stack beside Your day; on tablets they sit side by side below it. (Changed 19 Dec 2026 with Cart Compass, see below.)
- **Sky background** (`components/layout/SkyBackdrop.jsx`, styles in `index.css`): three soft gradients and a fine grain behind the top of every page, fading into the canvas. The colours follow the real time of day (`lib/sky.js`: dawn 5–9, day 9–16, dusk 16–19, night otherwise, with faint stars at night) and have light and dark versions. Cards stay solid, so contrast is unchanged.
- **Logic:** `lib/dashboard.js` (`buildDayPlan`, `getTodayProgress`, `getWeekSummary`, `minutesUntil`), with unit tests.
- **Clean-up:** the Goals and Achievements cards, the old header, stat tiles, task, schedule and XP cards are gone, and so are the unused `ui/StatTile` and `ui/ProgressRing`. `calendarStyles.js` moved to `components/timetable/` now that the dashboard uses it too.
- **Quality checks:** 331 tests. Checked in Chromium at 390, 820 and 1440px, light and dark, at every time of day. Main bundle 183 KB gzipped.
- **More eye-catching background (12 Dec 2026, at the user's request, chosen from two previews; both went live):**
  - **Living sky in the Today card** (`SkyScene.jsx`, styles under `.scene` in `index.css`): sky colours for the hour; the sun (6 am–6:30 pm) or a crescent moon placed by the real time along an arc (`getCelestialPosition` in `lib/sky.js`); clouds drifting by day; a star field with a few twinkling stars at night; three layers of hills, the nearest in the card's own surface colour so the scene melts into the level strip. After sunset the card switches to the dark text colours (it gets the `dark` class), with a soft text shadow where text crosses the moon; its dialogs render outside the card so they keep the app's theme. The rings and legend sit on a frosted panel so they stay readable over any sky, and shrink slightly on phones.
  - **Drifting aurora** behind every page (`SkyBackdrop`): three soft lights in the period's colours that drift slowly, over the existing gradients and grain.
  - All motion (clouds, stars, aurora) runs only when the device allows motion. Pure CSS and SVG, no images and no new packages. 333 tests; main bundle 184 KB gzipped.

### Reminders before exams, events and meetings (21 Dec 2026)
Requested by the user: a notification half an hour before each event or meeting. Approved as proposed ("Build reminders"): 30 minutes by default, classes off unless switched on, turned on per device.
- **Settings → Reminders** (only when signed in, and only once the Supabase part is set up): **Turn on** asks the browser for permission and gives this device a notification address. Then **When** (10, 15 or 30 minutes, or 1 hour before; shared by every device of the account), **Classes too** (off by default), **Send a test** and **Turn off**. On iPhone and iPad in Safari the card explains Add to Home Screen first (Apple allows notifications only there); if notifications are blocked it says how to allow them. No dead buttons: each state shows only what works.
- **What's reminded:** every exam and event with a start time that hasn't started yet, and, with Classes too, each class session over the next four weeks (300 at most). The notification says what it is and when ("In 30 minutes · 2:15 pm – 3:15 pm · Room 312"; "Exam ·" first for exams). Tapping it opens My Schedule on that day.
- **How it works:** the app works out the list from the planner on the device (`lib/reminders.js`, pure) and sends it to the account about 3 s after a change, every hour, and when reminders are turned on (`services/reminderService.js`). Supabase keeps it in `reminders`, with each device in `push_subscriptions` (`supabase/schema.sql`: own rows only, through `security definer` functions; no direct table access). Every minute a `pg_cron` job calls the **send-reminders** Edge Function (`supabase/functions/send-reminders/`), which claims what's due and sends it as Web Push, encrypted for each device (VAPID and aes128gcm written with WebCrypto, no libraries), and forgets devices the push service no longer knows. It makes its signing keys on its first run and keeps them in a private schema; the app reads only the public half.
- **This device:** `public/sw.js`, a service worker that only shows notifications and opens the right page. It never caches, so every deploy still reaches everyone straight away. `services/pushService.js` handles permission and the subscription; signing out or deleting the account turns this device's reminders off too, and the last device turning off marks the account's reminders off.
- **New parts:** `components/ui/Switch.jsx`, `features/settings/SettingRow.jsx` (moved out of SettingsPage) and `RemindersCard.jsx`, `state/useReminders.js`, and a white status-bar badge and monochrome icon drawn from the logo. The choices live in `profile.reminders` (no schema change).
- **Setup (the user, once):** run `schema.sql` again and deploy the function with JWT verification off (`docs/reminders-setup.md`). Until then the card stays hidden and nothing else changes. The Google Play app needs a new build with notifications switched on.
- **Quality checks:** 687 tests (17 for the list and wording, 13 for the upload service, 6 for the device side, 13 for the card, 10 for the function, including the RFC 8291 test vector). The SQL was run twice in Postgres (PGlite) with checks for each function and the clean-up. End to end: the real SQL behind a stand-in Data API, the real function in Deno and a stand-in push service that decrypted the message. In Chromium from `/SatsOps/` against a stand-in Supabase: turning on, the list sent and resent on changes, the test, a push shown by the real service worker with the icon and badge, tapping it opening My Schedule on that day, and turning off; at 390, 820 and 1440px, light and dark, with no errors or sideways scroll. (Chromium here can't reach Google's push service, so only the browser's own subscribe step was stood in for.)

### The user's logo (19 Dec 2026)
The user designed SatsOps' logo (an S that climbs into an arrow, with calendar rings at the top and a clock in the lower loop, in a coral-to-blue gradient, with the wordmark "Sats" dark and "Ops" indigo) and asked for it in place of the orbit mark.
- **Masters:** the mark and the whole logo cut out of the user's picture with a clean transparent edge (the clock face kept solid white so it reads on dark screens): `docs/brand/satsops-mark.png` and `docs/brand/satsops-logo.png`. Every size below is drawn from the mark.
- **In the app:** `BrandMark` shows the mark (`src/assets/satsops-mark.png`, 32 px tall) beside the wordmark, now bold, in the phone top bar, the menu, the narrow tablet menu, the loading screen and the sign-in screens. The wordmark stays in Inter (no new font).
- **Browser and installed app:** `favicon.png` (the tab and the privacy and delete-account pages); the installed-app icons are the mark on white (a rounded tile for "any", full-bleed with the mark inside the safe circle for maskable and Apple). The link-preview picture (`og-image.png`) shows the new logo.
- **Google Play:** the Android app's launcher icons, round icons and splash, the 512 px store icon and a new light feature graphic use the logo; the seven phone screenshots were taken again, so the top bar shows it.
- **Copy:** the page description, the link preview and the web manifest no longer mention habits (not built yet); they list classes, exams, tasks, shopping and spending.
- **Quality checks:** 628 tests. Checked in Chromium at 390 (light and dark), 820 and 1440 (light and dark) and on the privacy page: the logo loads everywhere, no sideways scroll, no errors.

### Photos of dark-mode emails (19 Dec 2026)
Reported by the user with a screenshot: a phone screenshot of a placement email in dark mode (white text on black, a raised "th" in "19th December") found nothing ("We couldn’t find any classes or dates in this photo").
- **Why:** the photo reader looks for dark ink on light paper. On a black page it took the background for ink and found a "table" in it, and the whole-page reader's border eraser (which paints long dark runs white) painted over the background between the letters, so the text that came out was nonsense.
- **Reading the photo:** a page of light text on a dark background (dark mode, a blackboard) is now turned round to dark on light first, in both readers (`isLightOnDark`, `invertPixels` in `lib/imageInk.js`; `drawPage` in `ocrService`). It decides from the most common brightness and from whether what stands out is lighter or darker, so a dim photo of paper is left alone. Small text, as in a phone screenshot saved at a lower size, is enlarged (up to 3 times, 8 megapixels at most) to the line height OCR reads best (`textLineHeight`); a raised "th" now reads as "th" too.
- **Finding the items** (`lib/capture.js`): "X will conduct/hold/host a Y on …" becomes **"X Y"** ("A Y will be conducted by X" too, but not "We"); talk, PPT, conclave, summit, panel, hackathon, competition, drive, fair, convocation, appointment and rehearsal count as events; the words next to the date decide whether it is an exam, event or task (a bracketed sign-up deadline no longer turns an event into a task); a raised "th" read as a mark (`19™`, `19"`, `19!"`) still reads as a date; the phone's status-bar clock is ignored; a "Reporting time:" line on the same day adds to the event instead of making a second one; the venue and the title stop at the next labelled detail ("Dress code: …"); "Nomination Link: Fill in form (Deadline: …)" becomes the task **"Fill in the nomination form"**.
- **Result:** the user's screenshot now gives the company's pre-placement talk as an event with its date, time and venue (Placements), and **Fill in the nomination form** due that morning, also at full phone resolution and in light mode. The earlier exam-timetable photos (straight, tilted, shadowed, large) and the sample email give exactly the same items as before. Tests use made-up text and pixel grids only.
- **Quality checks:** 628 tests (12 new). Checked in Chromium at 390px: read, review, add, then both on My Schedule.

### Burn Rate: a spending diary with a Top 10 (19 Dec 2026)
Requested by the user: an expense sheet with a "crazy name" as a 4th mini tab, typed in by hand for now (reading bank SMS later), and a page to see the history and a Top 10 that shows, for example, that chai cost more than anything else. The user approved the proposal (the name Burn Rate, a flame icon).
- **Quick add:** type `chai 25` and press Enter: ₹25 of Chai is saved for today. It also reads `25 chai`, `auto 120 rs`, `chai ₹25`, `rs60 samosa`, `petrol 500/-`, `1,250` and paise. A number marked with ₹, rs, $ and the like is the amount, otherwise the last number (`2 samosa 30` is ₹30 of "2 samosa"); words like "for", "paid" and "to" are dropped from the ends. While typing it says what it will save ("Saves Chai · ₹25 for today."); if the amount or the name is missing it says so and saves nothing.
- **Page** (`/expenses`, "Burn Rate" in the Plan menu): Add spend (a form with the name, amount, day and an optional note), the quick add, and totals for **today**, the **last 7 days** and **this month**. Then a month switcher (‹ December 2026 ›, back to the month of the oldest spend; `?month=2026-11`) with the month's total and number of spends, the **Top 10** for that month or all time (`?top=all`): spends added up by name, biggest first, with how many times, bars against the biggest, and the first called out as the **Biggest burn** with its share of the month. Below, **Day by day**: every spend under its day with the day's total. Tap a spend to edit or delete it (delete asks first).
- **Grouping:** by name, ignoring capitals and spaces, so "Chai" and "chai" are one line. A plain lower-case first word gets a capital ("chai" → "Chai"; "iPhone" stays). No categories to pick.
- **Dashboard:** a 4th tab, **Burn Rate** (Your day, Cart Compass, This week, Burn Rate): today's and this month's totals, the quick add, this month's biggest burn and the latest three spends (tap to edit). On desktops it is a full-width card under This week, with the latest spends beside the rest (a container query), so the two rows line up.
- **Data and rules:** a new planner list `expenses` (title, amount in the profile's currency, `spentOn`, note, `source: 'manual'`), added through `ADDED_LISTS`, so **no schema change** and older open pages keep syncing. It syncs with the account like the rest of the planner. **No XP** for spending: it's a diary, not a goal. Totals are always worked out, never stored. `lib/expenses.js` (`parseQuickExpense`, `validateExpenseInput`, `summariseSpending`, `getTopSpends`, `groupExpensesByDay`, month helpers), `services/expensesService.js`, `addExpense`/`editExpense`/`removeExpense`, `useExpenses`; `formatMonth` moved to `lib/dates.js` and `currencySymbol` added to `lib/money.js`. The local sample week has a month of spends (chai twice a day tops it).
- **Privacy:** the privacy policy lists spending notes and says SatsOps does not connect to a bank, read text messages or handle payments; the Play answers declare **Financial info → Purchase history** (optional, app functionality) and say Burn Rate is not a financial product (`docs/play-store.md`). The listing text has a Burn Rate section, and a 7th Play screenshot shows it (`docs/play/7-burn-rate.png`; the home-screen shots now show four tabs).
- **Also fixed:** on phones narrower than 360 px (320 px, folding-phone cover screens) the Today card pushed the page 26 px sideways, and on 344–375 px phones its "Commitments" row only fitted by spilling into the card's padding. The card now fits, with slightly smaller rings below 390 px.
- **Quality checks:** 616 tests (37 for the quick add and totals, 11 page and dashboard tests: adding in one line, what's missing, an earlier day with a note, editing and deleting, months and the address, the first spend, the dashboard tab). Checked in Chromium at 320, 390, 820 (dark), 1024, 1280 and 1440 (light and dark): no sideways scroll, no errors.

### Home screen tabs (19 Dec 2026)
Requested by the user with a drawing: on a phone the home screen was one long scroll.
- **Phones and tablets:** the Today card stays on top (greeting, Add, today's progress, level). Below it, three mini tabs: **Your day**, **Cart Compass** and **This week** (the user's order), each with its icon; only the chosen card shows. A sideways swipe on the card moves to the next or previous tab (never while a form is open); arrow keys, Home and End work on the tabs. The tab stays in the address (`/?tab=cart`), so a refresh, an update or Back returns to it, and switching never jumps the page to the top. The page is about half as long (about 1,100–1,350 px on a 390 px phone, from 2,480 px).
- **Desktops:** every card at once: Your day beside Cart Compass, This week underneath at full width.
- **Coming up removed** at the user's request (with its helpers `getUpcomingTasks` and `getTasksWithNextOccurrence`). Exams, events and deadlines stay on My Schedule and the Tasks page.
- **Also fixed:** on narrow phones (360 px) the Today card's "2 left" broke onto two lines; its numbers now stay on one line, down to 320 px.
- **Code:** `DashboardTabs`, `dashboardTabs.js` (`DASHBOARD_TABS`, `isDashboardTab`, `DESKTOP_QUERY`) and `useDashboardTab` in `features/dashboard/`; `DashboardPage` picks the tabs or `DashboardGrid` with `useMediaQuery`. Tests open a tab with `openDashboardTab` (`test/dashboard.js`). The Play screenshot of Your day (`docs/play/2-your-day.png`) now shows the tabs.
- **Quality checks:** 566 tests (tabs, the address, keys, swipes, an open form, the desktop grid). Checked in Chromium at 320, 360, 390, 820 (dark) and 1440px: no sideways scroll, no errors.

### Every account starts from zero (19 Dec 2026)
Reported by the user with a screenshot: a new tester's account opened at Level 9 (Operator) with the sample week, because the setup form offered **Explore with sample data** and preselected **Keep what's on this device** when the browser still had the pre-accounts sample planner.
- **One rule:** every planner made for an account starts empty: level 1 (Initiate), 0 XP, no tasks, classes, exams or habits. The setup form has no start choice; it says "You start with an empty planner at level 1". A returning account on a new device also gets an empty planner with its saved details (its online copy arrives by sync).
- **Removed:** the start choice (`START_OPTIONS`, `getReturningStart`), copying this browser's older planner into an account (`readLocalUserDb`, `clearLocalUserDb`, `hasLocalUserData`), "Reset sample data" for signed-in people (Settings keeps **Clear everything**; the error screen offers **Start again with an empty planner**), and leftover "Phase 6" and "sample data" lines in Settings and planned pages. The sample week stays only in the local build without Supabase.
- **Code:** `createAccountData(accountId, { details })` in `services/appDataService.js` is the one way an account's planner is made; `validateOnboardingInput` always returns `start: 'fresh'` (still saved as `start_mode`).
- **Quality checks:** 562 tests, including a new account and a returning one with the sample week still in the browser. Checked in Chromium against a stand-in Supabase at 390px light and 1440px dark: setup form without start choices, home at Level 1 with 0/100 XP, the empty planner uploaded to the account.

### A home screen with only what's built (19 Dec 2026)
Requested by the user before Monday's launch: remove what belongs to later phases from the home screen.
- **Hidden until built:** the Habits card, habits in today's rings, the week's habit stats and Goals, the latest badge, and the Habit Tracker, Goals and Achievements menu items (with their "Grow" heading). The level in the top bar and sidebar is no longer a link to the planned Achievements page. Typing a planned page's address still shows its calm planned state.
- **In their place:** today's ring counts tasks, beside the **commitments** (classes, events, exams) still ahead and the **free time** left today (the calendar's free-time rule). This week shows **days with XP** and the **best day** instead of habit check-ins and streak. On desktops This week moves under Your day, so the two columns line up; phones keep the same order.
- **Code:** one switch per area, `isAvailable` in `config/navigation.js` (`isFeatureAvailable`, `getMenuItems`); `getRestOfDay` and the week's `bestDay`/`activeDays` in `lib/dashboard.js` (with tests). Setting an area's `isAvailable` brings its parts back; `DashboardLaterFeatures.test.jsx` keeps them tested with the switch on.
- **Quality checks:** 569 tests. Checked in Chromium at 390px light (and the menu), 820px dark and 1440px light: no planned-feature text, no sideways scroll, no errors.

### The Google Play app, version 1.0.0 (19 Dec 2026)
Approved by the user: the Play Store version starts now, alongside Monday's website launch.
- **How it works:** a Trusted Web Activity made with Google's Bubblewrap (`android/`): a tiny Android app, `com.satsops.app`, that opens the live site full screen in Chrome. Google sign-in keeps working (Google blocks it inside ordinary in-app browsers) and every website deploy reaches the app at once; a new upload is only needed for a new name, icon or colours. Targets Android 16 (API 36), runs on Android 7.0 and later, and asks for no permissions.
- **Built and signed:** the app bundle for Play and an APK to try on a phone, signed with an upload key that the user keeps (never in the repository; `android/.gitignore` blocks key files). Checked with Android's own tools: package, version 1, target 36, the key's fingerprint, and only live-site addresses inside.
- **Store listing:** `docs/play-store.md` has the listing text, every Play Console policy answer (Data safety, content rating, target audience 18+, app access for reviewers), the closed-test steps and how to make a new version. Icon, feature graphic and six phone screenshots of the sample week are in `docs/play/`.
- **Privacy policy:** a new "The Android app" section (same site, nothing more collected, no permissions), and "no analytics tools; the last-visit time is the only usage record".
- **Still needed:** `assetlinks.json` at the root of `satspatil98-del.github.io` (a second, tiny public repository) so the app shows no address bar, then the Play app-signing fingerprint added to it after the first upload.

### Delete my account (19 Dec 2026)
Needed for the Play Store: an app with sign-in must let people delete their account inside the app and from a web page.
- **Settings → Account → Delete my account:** a confirmation names the account and lists what goes (profile, planner, feedback, on every device; can't be undone). It deletes straight away, signs out, and removes the planner and "Continue as" from this device. Nothing is sent back afterwards (sync stops first). If it fails, nothing changes, sync carries on, and a message says why.
- **Database:** `delete_my_account()` in `supabase/schema.sql` deletes only the signed-in person's own login; their profile, planner and feedback go with it (the tables already cascade). **The user runs `schema.sql` once more** to switch it on; until then the button says "deleting accounts isn't switched on yet" and deletes nothing (`docs/accounts-setup.md`).
- **Public page:** `delete-account.html` on the live site (steps, what is deleted, other devices), linked from the privacy policy, for the Play listing's account-deletion link.
- **Quality checks:** 562 tests (deleting after confirmation without uploading again, a failed deletion that keeps everything and keeps syncing, forgetting the account on the device). Checked in Chromium with the real Supabase library against a stand-in project at 390px dark and 1440px light: the call carries the person's sign-in token, and nothing is left on the device.

### Install SatsOps like an app (19 Dec 2026)
Requested by the user, who wants SatsOps on the Play Store. Google's rules make that about three weeks away for a new developer account (a 14-day closed test with 12 testers, then review), so the user approved launching the website on Monday as an installable app and starting the Play Store version now.
- **Installable:** a web app manifest and app icons. On Android, Chrome offers to install it (and Settings has an **Install app** button when it does); on iPhone, Safari's Share → Add to Home Screen. It then opens full screen from its own icon, with the indigo SatsOps icon, and every update still arrives by itself (it is the same live site). Checked with Chrome's own installability check: no errors.
- **Settings → Install the app:** the button only when the browser offers it, the right steps on iPhone or other browsers, "Installed" once done, and nothing inside the installed app.
- **Code:** `public/manifest.webmanifest`, `public/icons/`, `lib/install.js` (with tests), `hooks/useInstallApp.js`. No new packages and no service worker (Chrome no longer needs one to install).
- **Quality checks:** 558 tests (the install modes, and five Settings tests: the browser menu hint, iPhone, hidden in the installed app, a declined and an accepted install). Checked in Chromium at 390px dark and 1440px light, under `/SatsOps/`.

### Repeating tasks (19 Dec 2026)
Requested by the user: when adding a task, say whether it is one-time or repeating. A repeating one shows on its days; if it isn't done that day or the next, it leaves the home screen until its next day.
- **Form:** a **Repeats** list next to the date: Does not repeat (the default), Every day, Every weekday (Mon–Fri), Every week (pick the days; the first day's weekday is picked to start with) or Every month (on the first day's date; the last day in shorter months). For a repeating task the date is its **First day**. A hint explains the "one more day" rule.
- **Home screen:** a repeating task shows on each of its days with a repeat icon and its rule ("Every Mon and Thu"). Ticking it gives its usual XP and it comes back on its next day. Not done on its day: it stays one more day marked **From yesterday**, then drops off until next time, with no XP and no penalty. A daily task never shows twice (today's replaces yesterday's). One-time tasks are unchanged: they stay overdue until done.
- **Tasks page:** each repeating task is listed once, under its next open day (today's if it is still open); each day done shows under Completed. **My Schedule** shows every occurrence; a past one not done says **Missed**, and a future one can be ticked early.
- **Data:** one stored task with a `repeat` rule and a `completions` map (date → when it was ticked), no copies per day, so it syncs like any task and needed **no** schema change. XP for each day is under `<task id>@<date>`, so unticking gives back only that day's XP and deleting the task keeps what was earned. Editing changes every day from then on. `lib/repeat.js` (rules, occurrence views, the home-screen rule) with unit tests; `setOccurrenceCompleted` in `tasksService`; `toggleTask(id, date)`.
- **Quality checks:** 548 tests, including seven page tests (adding a weekly task, the checks on the form, ticking and unticking on the home screen and Tasks page, "From yesterday" and dropping off the day after, a daily task on the calendar with Missed and ticking early, editing, deleting) and a two-device sync test. Checked in Chromium at 390px dark and 1440px light on Sat 19 and Sun 20 Dec.

### Everyone gets each update automatically (19 Dec 2026)
Requested by the user before the launch on Monday 21 Dec: every change pushed to the live site should reach every user, without them having to know to reload.
- **How it works:** each deploy publishes `version.json` with the commit id. The app checks it when it is opened, when the person comes back to it or goes online (at most once a minute), and every 5 minutes while visible. It reloads only when there is a newer version, never just because the app was opened.
- **Switching safely:** opening the app or coming back to it with a newer version live loads it straight away (the user asked for this on 19 Dec). A version found while someone is using a page waits until they open another page or leave the app. It never reloads with a form or dialog open, so nothing half-typed is lost, and it tries only once per version. Everything added is already saved on the device (and synced) before a reload.
- **If they stay on one page:** a bar says "A new version of SatsOps is ready" with **Reload now**. It is hidden while the sync notice (an older page that stopped syncing) is showing, so there is only one message.
- **Code:** `lib/appUpdate.js` (pure rules), `services/appVersionService.js`, `state/useAppUpdate.js`, `components/layout/AppUpdateNotice.jsx`, the `buildVersion` plugin in `vite.config.js`. No new packages, and no service worker.
- **Quality checks:** 512 tests (the rules, plus six page tests: nothing when up to date, the bar, reloading on another page, not with a form open, once per version, no checks in a local build). Checked in Chromium against real rebuilt deploys under `/SatsOps/` while pages stayed open: the bar appeared, opening another page loaded the new code, a half-typed task was kept when the app went out of sight and the reload happened after the form closed, Reload now worked on desktop, and nothing reloaded when there was no new version. Then checked again after the change to switching on opening: coming back after a deploy, and opening the app while the browser still had the old page saved, both loaded the new code at once with no bar; opening with nothing new didn't reload; coming back with a half-typed form kept it and showed the bar instead.

### Cart Compass: shopping list by priority (19 Dec 2026)
Requested by the user: a list where people rank what they plan to buy, so they buy the important things first, with a card on the home page, High, Medium and Low groups, each group's total and the overall total. The user chose the name from a proposal, rupees by default, no monthly budget for now, and "Bought this week" for 7 days, then a separate Shopped tab with the date bought.
- **Page** (`/shopping`, "Cart Compass" in the Plan section of the menu): a **To buy** tab with "You plan to spend" (overall total, number of items and a bar split by priority), then a card per priority (High "Buy these first", Medium "Next, when you can", Low "Nice to have") with its items, its item count and its total, and "Add to High/Medium/Low". Items show the price, quantity × price, a need-by date (a badge when it is close or past) and the note. Tick an item when bought: it moves to **Bought this week** (with the date) for 7 days, then leaves the list. The **Shopped** tab keeps every bought item by month, with each month's spend and a search box. Untick, edit or delete from either tab (delete asks first). The tab is in the address (`?view=shopped`).
- **Item dialog:** item, priority, price each ("Your best guess is fine"; commas and ₹ are accepted), quantity, a live total, need-by date and note (optional), and the bought date for bought items.
- **Dashboard card** (right column, under Coming up): what is left to spend, the priority bar, and the next three items to buy (tickable), with Add item and a link to the page. The dashboard now has two columns on desktops: today on the left (Your day, then Habits) and what's ahead on the right (Coming up, then Cart Compass); on tablets Coming up and Cart Compass sit side by side.
- **Currency:** Settings has a Money card with a currency list (rupee by default; also US dollar, euro, pound, dirham, Singapore, Australian and Canadian dollar). Amounts use each currency's own grouping (₹1,25,000; $125,000) with no decimals for whole amounts (`lib/money.js`).
- **Sync:** items and the currency sync between devices like the rest of the planner. Adding the list did **not** change the schema version, so a phone still running the previous version keeps syncing (it passes the new list along untouched) instead of stopping until reloaded. If a future update ever does stop an older page from syncing, a notice now says so on every page with Reload page (`SyncUpdateNotice`), not only in Settings.
- **Logic:** `lib/shopping.js` (`summariseShopping`, `validateShoppingInput`, need-by status, recent purchases, months) and `lib/money.js`, with unit tests; `services/shoppingService.js`; UI in `components/shopping/` and `features/shopping/`.
- **Quality checks:** 492 tests, including two-device sync tests for adding, ticking, editing on both devices while apart, deleting, the currency and a planner from before Cart Compass. Checked in Chromium at 390, 820 and 1440px, light and dark, and end to end with two browsers signed in to the same account against a stand-in Supabase: each change on one appeared on the other after a focus, and a third device signing in for the first time got everything.

### Phase 6b: planner sync between devices (12 Dec 2026)
Reported by the user: an exam added in one browser did not appear in another browser signed in to the same account, because each planner was kept only in the browser that made it.
- **One planner per account, everywhere:** a new `planners` table (one row per account, Row-Level Security: own row only, `revision` for safe concurrent saves) in `supabase/schema.sql`; `services/cloudPlannerService.js` reads and writes it.
- **Merge rules** (`lib/plannerSync.js`, pure): items are combined by id; the newer `updatedAt` wins (the online copy on a tie); a deleted item is remembered (`deletions`, 180 days) so it isn't brought back unless edited later; Reset and Clear everything set `resetAt`, so other devices drop what they had before. Local changes always get a stamp newer than the version they replace, even when a device's clock is behind. Every device ends with the same planner.
- **Change recording:** `storage.updateDb` compares before and after each change and stamps it (`recordChanges`); writes are announced to `watchDbWrites` listeners with their origin (`app` or `sync`).
- **Sync service** (`services/syncService.js`): first sync when the workspace opens (a new device gets the account's planner straight away, with a "Welcome back" note and no setup form); uploads about 1.5 s after a change; checks on focus, when the page is shown, when back online and every minute while visible, asking only for the revision when nothing changed; retries on a conflict; sends waiting changes before Sign out; never overwrites an online copy saved by a newer version; keeps working locally when offline or when the table is missing.
- **Schema v4:** adds `deletions` and `resetAt` (migration step 3). Older pages still open refuse v4 data and ask for a reload.
- **Settings:** a Sync row ("Synced just now", "Offline", "Not switched on", "Update needed" with Reload page, or the error) with a working **Sync now**; Reset and Clear everything warn that they apply on every device. Other tabs of the same browser reload too (`storage` event).
- **Privacy policy and setup guide** updated: planners are stored in the account, the owner can see them, Clear everything empties them everywhere, and how to turn sync on.
- **Quality checks:** 434 tests; a two-browser check in Chromium against a stand-in Supabase (see the definition of done in §7).

### Phase 6a: Google sign-in, setup and feedback (12 Dec 2026)
- **Account gate:** `AccountProvider` (state/) restores the Supabase session, listens for sign-in changes and exposes `signIn`, `signOut`, `openWorkspace`, `createPlanner` and `sendFeedback` through `useAccount()`. `AccountGate` shows a splash, the sign-in screen, the setup screen or the app. `AppRouter` creates the router only once the gate opens.
- **Sign-in screen:** "Plan your week. Level up your days.", Continue with Google (with a spinner while Google opens; "Continue as <name>" for the person who last signed in on this device), what SatsOps does, a privacy note and, on desktop, a preview of the Today card.
- **Setup screen:** name, occupation, course or role, day start and end, (until 19 Dec 2026 it also asked how to start; now every account starts empty at level 1). Validation lives in `lib/account.js`; invalid fields are focused and explained. Shown only to new accounts: a returning account skips it (see below).
- **Per-account storage:** `services/storage.js` keeps one planner per account (`satsops:v1:<id>`) and a separate theme hint (`satsops:theme`) that `index.html` reads before the first paint.
- **Feedback:** `components/feedback/` (button, dialog, star rating). Validation and the row shape live in `lib/feedback.js`.
- **Settings:** account card (avatar, name, email, Sign out, Send feedback), Clear everything (with a confirmation), and copy that explains where data is kept. The dashboard's Habits and Goals cards now show an empty state for a fresh planner.
- **Database:** `supabase/schema.sql` creates `profiles` and `feedback` with check constraints and Row-Level Security; `docs/accounts-setup.md` walks through Supabase and Google Cloud step by step.
- **Privacy policy:** `public/privacy.html` (static, works without signing in, light and dark), linked from the sign-in screen. It lists exactly what is collected, where it is kept, and how to delete it. Added during setup because Google's Branding page needs it before the app can be published.
- **Sharing:** link-preview tags and `public/og-image.png`; the deploy workflow passes the site address, the commit id (shown as the app version in feedback) and the Supabase settings to the build.
- **Quality checks:** 299 tests (unit tests for account and feedback rules and per-account storage; 15 integration tests for the whole account flow; a test that a build without Supabase shows no account controls). Checked end to end in Chromium against a stubbed Supabase, also under `/SatsOps/`. The Supabase client loads in its own chunk (219 KB raw) only when sign-in is on; the main bundle is 182 KB gzipped.

- **Returning accounts are recognised (fix, 12 Dec 2026, reported by the user):** a registered person had to go through Google's account list and the whole setup form again on every new phone or browser.
  - **No setup form for a registered email:** when the account has no planner on this device, `openWorkspace` looks up its saved profile. If there is one, it builds this device's planner from it and opens the app with a "Welcome back" note. That planner starts empty at level 1, like every new planner (since 19 Dec 2026). Only new accounts see the form, or a registered one when the profile can't be loaded.
  - **No forced account list:** sign-in no longer sends `prompt=select_account`, so Google returns straight away when one Google account is signed in there.
  - **"Continue as <name>":** the device remembers the email and name of the last account (`satsops:last-account`). The sign-in screen offers a one-tap button that passes the email to Google as `login_hint`, plus "Use another Google account", which shows Google's list.
  - A visit in the same browser still opens the app directly from the saved session (checked in Chromium). The privacy policy now mentions the remembered email and name.
  - **Quality checks:** 348 tests (returning on a new device, keeping this browser's planner, the sample week, falling back to the form, what is sent to Google). Checked end to end in Chromium with the real Supabase library against a stand-in project, at 390 and 1440px, light and dark.

## 9. Pending work and open questions

- [ ] **Sync on the user's two browsers:** the `planners` table now exists and Settings shows "Synced". Confirm the exam appears in the second browser, then mark Phase 6b done.
- [ ] Sync limits to keep in mind: the same item edited on two devices while both are offline keeps the newer edit; a habit ticked on two offline devices for different days keeps one log (XP for both stays); devices with a badly wrong clock can lose a tie; deletions are remembered for 180 days; other devices update on focus or within a minute, not instantly (Supabase Realtime could push changes later); the owner can see planners in the dashboard (stated in the privacy policy).
- [ ] Phase 6: profile editing in Settings (the setup answers are fixed until then).
- [ ] **Accounts set up before 19 Dec 2026 with the sample week** (or this browser's older planner) keep it until the person uses Settings → **Clear everything** once (level 1, empty, on every device). Tell the testers who started that way.
- [ ] **Burn Rate step 2: spends from bank SMS** (asked for by the user, later). A website or an iPhone can't read text messages. The Android app could, but only with native code and Google's approval ("SMS-based money management" is an allowed exception, reviewed case by case). A first step that needs no permission: share or paste a bank SMS into SatsOps and it fills in the amount and the shop (Web Share Target, paste parsing), always reviewed before saving.
- [ ] **Burn Rate follow-ups (not requested yet):** a monthly budget or limit, export to a spreadsheet, and searching spends. Same-name grouping only: "Chai" and "Tea" stay separate.
- [ ] **Cart Compass follow-ups (not requested yet):** a monthly budget (deferred by the user), a link to buy online, and sharing a list with someone. The sync limits above apply: the same item edited on two devices while both are offline keeps the newer edit.
- [ ] **Reminders setup (the user):** run `supabase/schema.sql` again and deploy the `send-reminders` function with JWT verification off (`docs/reminders-setup.md`), then turn reminders on in Settings and send a test. Upload the Play build with notifications switched on.
- [ ] **Reminders, limits:** a computer only gets them while the browser is running; a reminder for a time changed on a device that is offline goes out at the old time until the device is back online; reminders follow the device's clock and time zone when the list was made; a device that is offline when a reminder goes out gets it when it's back, unless the event has started by then. Possible later: a daily summary in the morning, reminders for tasks with a due time, and per-item "remind me" choices.
- [ ] Free Supabase projects pause after 7 days without use and have no downloadable backups; restore from the dashboard, or move to a paid plan before a wider launch.
- [ ] **Play Store (approved 19 Dec 2026):** the app bundle, listing and policy answers are ready (`docs/play-store.md`); Delete my account is built (the user runs `schema.sql` once more to switch it on). Still to do: the `satspatil98-del.github.io` repository with `assetlinks.json` (proof the site owns the app), then the Play app-signing fingerprint in it after the first upload. The user creates the Play developer account ($25, identity check), gives a support email for the listing and recruits about 15 testers for the 14-day closed test; then apply for production.
- [ ] **Launch on Monday 21 Dec 2026:** before then, the user checks that the Google sign-in app is published ("In production", not Testing, or only listed test users can sign in), that Supabase's Site URL and redirect list include the live link, and tries the whole first-time journey with a Google account that has never used SatsOps, on a phone.

- [ ] **Photos from phones:** fixed for every cause found (see the changelog, 13 Dec). Confirm on the user's other phone that the photo now reads, or that the message names the cause. If it says HEIC, decide whether to read HEIC photos in Chrome too: that needs a HEIC decoder (libheif, LGPL, about 1.5 MB, downloaded only when a HEIC photo is chosen), a new dependency that needs the user's approval.
- [ ] **Two-photo exam import** (approved 12 Dec 2026, next): several photos at once in one upload box; a photo of the subject list fills a "Your subjects" box (add or remove subjects); exams in the date sheet are matched to those subjects, so only yours are ticked. Free and on the device, no AI. Until then a full date sheet gives every exam, and the ones that aren't yours have to be unticked.
- [ ] **Phase 3c step 2: Plan my day**, then **step 3: calendar export (`.ics`) and the "My week" share card**.
- [ ] Achievements are no longer on the dashboard (only the latest badge, linked). They return as a full page in Phase 5.
- [ ] Add from a file reads English text only. Photos of handwriting, tables without ruled lines, strong perspective (a page photographed at an angle) and white text on dark-filled header rows inside a light table can still be misread (whole dark-mode pages are fine since 19 Dec); the review step catches this. A vision model in Phase 7 would help.
- [ ] Confirm what "easier to fetch it down" means: read as export/download (`.ics` and share card). Adjust if it meant something else.
- [ ] Phase 5: automatic achievement unlocking. Phase 1 displays seeded unlocks only.
- [ ] Phase 3c: replace the seeded schedule blocks (today only) with ones from Plan my day.
- [ ] Phase 7: decide whether to keep in-browser OCR or move to a vision model via an Edge Function (better on photos of paper and handwriting).
- [ ] Code-split routes: the main chunk is now 587 KB raw (182 KB gzipped), over Vite's 500 KB warning. React Router's route `lazy` would load each page on demand. OCR, PDF.js and Supabase are already split out.
- [ ] **Repeating tasks, limits:** the same repeating task ticked for different days on two devices while both are offline keeps the later tick only (the XP for both stays); a "skip this one" and editing a single day are not built (editing changes every day). Ask users whether they want an end date or "every 2 weeks".
- [ ] Linked revision tasks stay when their exam is deleted; the dialog says so. Revisit if users want them removed together.
- [ ] Imported timetables (photo or file), and classes saved before 19 Dec 2026, start on the day they were added. To show earlier weeks, edit a class's first day (the dialog says so), one class at a time; a "first day" for the whole import in the review step would be quicker if users need it.

## 10. Changelog

| Date | Change |
|---|---|
| 2026-12-11 | Project named SatsOps. Requirements analysed. Architecture, design system, gamification model and roadmap proposed. |
| 2026-12-11 | Smart Capture v1 (add a task from a photo, in-browser OCR) and one-off dated events added to Phase 2 scope at the user's request. Phase 7 becomes Smart Capture v2 (AI extraction) plus timetable import. |
| 2026-12-11 | Architecture approved. Phase 1 built and verified: scaffold, design system, app shell, interactive dashboard, settings, sample data, 72 tests. P2 colour changed from amber to orange so gold stays exclusive to XP. |
| 2026-12-11 | Phase 2 built and verified: Tasks page and dialog, Add from photo (tesseract.js OCR + in-house extractor, review step, revision tasks), one-off events, Fixed Timetable page, dashboard integration, schema v2 with migration, 155 tests. |
| 2026-12-11 | Code pushed to GitHub (`satspatil98-del/SatsOps`, public). GitHub Pages deployment added: the workflow runs lint and tests, builds for `/SatsOps/` and publishes to https://satspatil98-del.github.io/SatsOps/. Router basename and asset paths now follow the base path. |
| 2026-12-11 | Phase 3 scope expanded at the user's request: calendar views, Gen Z-friendly design, Add from file (PDF, Excel/CSV, Word, images) with update-by-reimport (moved from Phase 7), export and share card. Installable and store apps deferred to a new Phase 9. |
| 2026-12-11 | Phase 3 plan approved. 3a built and verified: My Schedule calendar (day, week and month views, free time, URL state, swipe and keyboard shortcuts, editing from the calendar), `lib/calendar.js`, timetable dialogs moved to `components/timetable/`, arrow keys in `SegmentedControl`, 198 tests. |
| 2026-12-12 | 3b scope widened at the user's request: one Add menu (type it in, photo, file) on every planning page. 3b built and verified: `pdfjs-dist` added (lazy), in-house Excel, Word and CSV readers, timetable recognition, re-upload comparison, table-border removal before OCR, schema v3 (`source`, `sourceFile`), 258 tests. |
| 2026-12-12 | Phase 6a pulled forward before 3c at the user's request, so friends can try a shareable link. Built and verified: Google sign-in through Supabase (`@supabase/supabase-js` approved, lazy), setup screen, per-account storage on the device, feedback, Sign out and Clear everything, `profiles` and `feedback` tables with Row-Level Security, link preview, setup guide, 299 tests. Waiting for the Supabase keys to go live. |
| 2026-12-12 | Privacy policy page added (`public/privacy.html`, linked from the sign-in screen): Google requires a home page and privacy policy link before an external app can be published. Setup guide updated with the Branding step. |
| 2026-12-12 | Sign-in switched on for the live link: Supabase project (Mumbai) and Google client set up by the user; Project URL and publishable key added to `deploy.yml` (repository variables of the same name override them). The user confirmed real Google sign-in on a phone; Phase 6a is done. |
| 2026-12-12 | 3c widened at the user's request: a decluttered dashboard that shows progress at a glance, and a more eye-catching background. Plan approved in three steps. Step 1 built, signed off by the user from screenshots and pushed: four dashboard blocks (Today with activity rings and level, Your day, Habits and Coming up, This week), a time-of-day sky behind every page, `lib/dashboard.js` and `lib/sky.js`, `calendarStyles` moved to `components/timetable/`, `StatTile` and `ProgressRing` removed, 331 tests. |
| 2026-12-12 | A more eye-catching background, at the user's request: two previews (a living sky in the Today card, and a drifting aurora behind every page) shown as screenshots; the user chose both. `SkyScene`, `getCelestialPosition`, frosted rings panel, 333 tests. |
| 2026-12-12 | Fix, reported by the user with a screenshot: the dashboard's Add menu was cut off by the Today card and drawn under the level badge. Only the sky is clipped now, the card sits above the cards below, and menus open towards the side with room. Checked in Chromium on four pages at three sizes; `MenuButton.test.jsx` added, 335 tests. |
| 2026-12-12 | Fix, reported by the user: a registered person had to repeat Google's account list and the setup form on every new device. Returning accounts now get their planner from the saved profile with a "Welcome back" note, Google's account list is no longer forced, and the sign-in screen offers "Continue as <name>" (email passed to Google as `login_hint`) plus "Use another Google account". 348 tests. |
| 2026-12-12 | Fix, reported by the user: Add from a photo failed with "Failed to fetch dynamically imported module" on a page opened before the latest deploy (each deploy renames the reader's code file). The dialog now explains it and offers Reload page; after any failed read the photo stays in the box with Try again. 351 tests. |
| 2026-12-12 | The user asked whether reading photos needs AI. Answer: a free version without AI first, an AI option later in Phase 7. Fix, reported by the user with a screenshot: an exam date sheet photo came out jumbled. Photos of ruled tables are now read cell by cell (`lib/tableGrid.js`, `lib/imageInk.js`: adaptive ink, tilt correction, even lighting) and exam grids become one timed exam per slot (`readExamGrid`). 376 tests. |
| 2026-12-12 | Fix, reported by the user: an exam added in one browser was missing in another browser with the same account (planners were kept per browser). The user approved cloud sync (Phase 6b): `planners` table with Row-Level Security, item-by-item merge with deletions and resets (`lib/plannerSync.js`), `syncService` (on open, after changes, on focus, offline-safe), Settings sync row with Sync now, schema v4, privacy policy and setup guide updated. Needs `schema.sql` run once in Supabase. 434 tests. |
| 2026-12-12 | The user ran the sync SQL, then reported that their other browser still doesn't show changes (an earlier "Synced in both" reply was not a real check). Fix: a browser that opened before the `planners` table existed stopped syncing until reloaded; it now retries on the next change, focus or minute. Diagnosis continues. 434 tests. |
| 2026-12-12 | The user's screenshot showed "Not switched on": the `planners` table didn't exist in Supabase. `schema.sql` now ends with `notify pgrst, 'reload schema'`, and the setup guide explains how to check. After running the SQL again, the user reports Settings shows "Synced". |
| 2026-12-13 | Fix, reported by the user with a screenshot from another phone: Add from a photo said "The source image could not be decoded." with a broken preview. In Chrome that happens when the photo is HEIC (even with a `.jpg` name), empty (still downloading), not a picture, or changed by the phone after it was chosen. The photo is now copied into memory when chosen; images open with `createImageBitmap` and fall back to an `<img>` (a partly saved JPEG now reads); when neither works, the photo's first bytes give the reason and what to do (`lib/photoFile.js`), with no Try again for a photo that can't open, and the file name instead of a broken image. HEIC files are tried (Safari opens them). Photos up to 60 MB. 446 tests. |
| 2026-12-19 | Fix, reported by the user with a screenshot: a weekly gym session added on 7 Dec also showed in earlier weeks and months, because a class had no first day and so counted as always on. The class form now has **First day** (the day being viewed on My Schedule, otherwise today) and an optional **Last day**; classes saved before this start on the day they were added, so existing ones are fixed without re-entering them. The Fixed Timetable shows "From …", "Until …" or "Ended …" (dimmed, not counted). Checked in Chromium at 390 and 1440px. 503 tests. |
| 2026-12-19 | **Cart Compass** (requested by the user): a shopping list by priority with High, Medium and Low totals and an overall total, Bought this week (7 days) and a Shopped tab with dates, a dashboard card, and a currency setting (rupees by default). Dashboard columns rebalanced (today left, what's ahead right). At the user's request, made sure it syncs on every device signed in to the account: no schema bump (older pages keep syncing), two-device tests, a two-browser check, and an app-wide notice if an update ever stops a page from syncing. Privacy policy lists the shopping list. 492 tests. |
| 2026-12-19 | Before the launch on Monday 21 Dec, at the user's request: every deploy now reaches open pages on its own. The build publishes `version.json`; pages check it on open, on return and every 5 minutes, then reload at a safe moment (opening another page, or leaving the app, never with a form open, once per version), with a "new version is ready" bar and Reload now in between. No new packages. Checked in Chromium against real rebuilt deploys. 512 tests. |
| 2026-12-19 | Reported by the user with a screenshot: their gym class (gym started 7 Dec, entered into the app later) now showed only from 19 Dec. The class was saved before the form had a first day, and the earlier fix assumed it started the day it was added. Nothing was deleted: the class dialog now says when a class has no saved first day and that picking the real one (even a past date) brings those weeks back; the hint under First day says so too. Also at the user's request, updates now load as soon as someone opens the app or comes back to it (only when there is a new version); one found mid-use still waits for a safe moment. Checked in Chromium against real rebuilt deploys. 515 tests. |
| 2026-12-19 | **Stop from today** (approved by the user, so ending a class doesn't erase its history): removing a class that has had sessions now asks "Stop from today, or remove it completely?". Stop sets its last day (today if today's session has started, otherwise yesterday), so past sessions stay on the calendar and the Fixed Timetable shows it as ended; Remove completely deletes every week, as before. A class with no sessions yet can only be removed. `getStopDay` in `lib/timetable.js`, `stopFixedEvent` action. Checked in Chromium at 390px dark and 1440px light. 522 tests. |
| 2026-12-19 | **Repeating tasks** (requested and approved by the user): a task can repeat every day, every weekday, on chosen days each week, or monthly on a date. It shows on its days; if it isn't done it stays one more day ("From yesterday"), then waits for its next day. Listed once on the Tasks page with its rule and next day; the calendar shows every day (Missed for past ones not done). One task with a `repeat` rule and `completions` (no schema change, syncs everywhere); XP per day. `lib/repeat.js`. Checked in Chromium at 390px dark and 1440px light. 548 tests. |
| 2026-12-19 | The user asked to launch on the Play Store. Google requires new personal developer accounts to run a 14-day closed test with 12 testers before publishing, so the website launches on Monday as an **installable app** (manifest, icons, Settings → Install the app) and the Play Store version follows. Checked with Chrome's installability check. 558 tests. |
| 2026-12-19 | **Delete my account** for the Play Store: in Settings (deletes the login, profile, planner and feedback straight away, then clears this device), a database function in `schema.sql` that only deletes the signed-in account, and a public `delete-account.html` page; the privacy policy now points to it. Checked in Chromium against a stand-in Supabase. 562 tests. |
| 2026-12-19 | **Google Play app 1.0.0** (approved by the user): a Trusted Web Activity made with Bubblewrap (`android/`, package `com.satsops.app`, Android 16) that opens the live site in Chrome, with no permissions. Signed bundle and APK built and checked with Android's tools; the upload key stays with the user, never in the repository. Store listing, Data safety and policy answers, closed-test steps in `docs/play-store.md`; graphics in `docs/play/`. Privacy policy gains an Android app section. |
| 2026-12-19 | **Home screen shows only what's built** (requested by the user): habits, goals, badges and the Habit Tracker, Goals and Achievements menu items are hidden until those areas ship (one `isAvailable` switch each). Today's ring counts tasks beside the commitments and free time left; This week shows days with XP and the best day, and sits under Your day on desktops. 569 tests; checked in Chromium at 390, 820 dark and 1440. |
| 2026-12-19 | Fix, reported by the user with a screenshot: a new tester's account started at Level 9 with the sample week. **Every account now starts empty at level 1**: the setup form has no start choice, a returning account on a new device starts empty with its saved details, and a browser's older sample planner is never copied into an account. 562 tests; checked in Chromium against a stand-in Supabase. Existing accounts reset once with Settings → Clear everything. |
| 2026-12-19 | **Home screen tabs** (requested by the user with a drawing): on phones and tablets the cards below the Today card are mini tabs (Your day, Cart Compass, This week) with swipe, keys and the tab kept in the address; desktops show every card. **Coming up removed** at the user's request. The Today card's numbers no longer wrap on 360 px phones. 566 tests; checked in Chromium at five widths. |
| 2026-12-19 | **Burn Rate** (requested and approved by the user): a spending diary. Type `chai 25` and press Enter to note a spend for today; a page with today's, the week's and the month's totals, a Top 10 by name with the biggest burn called out, and every spend day by day, month by month; a 4th dashboard tab. Synced with the account, no XP, no schema change. Privacy policy and Play Data safety (purchase history) updated. Also fixed the Today card pushing 320 px phones sideways. 616 tests; checked in Chromium at six widths, light and dark. |
| 2026-12-19 | Fix, reported by the user with a screenshot: a **dark-mode email screenshot** (white text on black) found nothing. The photo reader now turns light-on-dark pages round before reading and enlarges small text; the email reader names hosted events ("X will conduct a Y" → "X Y"), reads a raised "th" read as a mark, ignores the status-bar clock, folds a same-day "Reporting time" into the event and turns "Fill in form (Deadline: …)" into a task. The screenshot now gives the talk (with its date, time and venue) and the nomination form; earlier photos read exactly as before. 628 tests; checked in Chromium at 390px. |
| 2026-12-19 | Before sharing the link, at the user's request (only the owner may change the app; others only use and install it): a `LICENSE` that says **all rights reserved, not open source** (use and install only, no copying or reuse without written permission), and the README brought up to date (current features and screenshots, no Habits or Coming up, a Licence section). Only the owner can push, and only pushes to `main` publish (`deploy.yml`). The repository stays public because GitHub Pages on a free account needs a public repository. |
| 2026-12-19 | **New logo** (the user's own design): an S that climbs into an arrow, with calendar rings and a clock. Used in the app's top bar and menu, the browser tab, the installed-app icons, the link preview, and the Google Play icon, banner and screenshots; masters in `docs/brand/`. The page description, link preview and web manifest stop mentioning habits. 628 tests; checked in Chromium at 390, 820 and 1440, light and dark. |
| 2026-12-19 | **Play listing describes only what's built**: the short and full descriptions and the Data safety row no longer mention habits, streaks, goals or badges (Google can reject a listing that promises features the app lacks). The Android bundle and APK were built again with the new logo, signed with the same upload key. |
| 2026-12-21 | **Reminders** (requested and approved by the user): a notification before each exam, event and meeting, 30 minutes before by default (10, 15, 30 or 60), and before classes if switched on, on every device where they're turned on in Settings. Web Push through a service worker that never caches, a `send-reminders` Supabase Edge Function run every minute by `pg_cron`, and two new tables; no new packages. Privacy policy, delete-account page and Play Data safety updated. Needs `schema.sql` again and the function deployed (`docs/reminders-setup.md`). |
