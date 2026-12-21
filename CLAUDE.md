# CLAUDE.md: SatsOps development conventions

SatsOps is a lifestyle-planning web app with tasks, a fixed timetable, generated daily schedules, habits, goals, XP, levels and achievements. Read `PROJECT_CONTEXT.md` first: it holds the vision, the decisions, the roadmap and the current status.

## Working agreement

1. **Build in phases.** Only work on the current phase in `PROJECT_CONTEXT.md` §7. Do not start a later phase without the user's approval.
2. **Explain before building.** Before any major architectural change (a new dependency, a new state pattern, a new folder or layer), explain it and get approval first.
3. **No dead UI.** Every button, link and control must do something real. A feature that is not built yet stays out of sight: off the menu and off other pages (`isFeatureAvailable` in `config/navigation.js`). Only its own address shows a calm planned state, with no fake controls.
4. **No premature backend.** No Supabase, APIs or network data until Phase 6. All data goes through `src/services/`. The approved exceptions are **Phase 6a** (accounts and feedback, see Accounts below): Supabase Auth plus the `profiles` and `feedback` tables, **Phase 6b** (planner sync, see Sync below): the `planners` table, and **reminders** (see Reminders below): the `push_subscriptions` and `reminders` tables, the `send-reminders` Edge Function and its `pg_cron` job.
5. **Test after every major feature.** Run lint, unit tests and the build, then take browser screenshots at 390px, 820px and 1440px widths.
6. **Keep the docs current.** After each feature, update `PROJECT_CONTEXT.md` (§8 completed features, §9 pending work, §10 changelog). Update this file when a convention changes.

## Commands

```bash
npm install        # install dependencies (Node ≥ 22.22)
npm run dev        # start the dev server at http://localhost:5173
npm run build      # production build to dist/
npm run preview    # serve the production build
npm run lint       # ESLint
npm test           # Vitest (watch: npm run test:watch)
```

Before calling any feature done, run `npm run lint && npm test && npm run build`, then check the UI in a real browser (see Testing).

## Stack

React 19 · Vite 8 · JavaScript (no TypeScript) · Tailwind CSS 4 (`@tailwindcss/vite`) · React Router 8 (`react-router`, data mode) · lucide-react · Inter Variable (`@fontsource-variable/inter`) · tesseract.js 7 (in-browser OCR for photos and scanned pages) · pdfjs-dist 6 (PDF text and layout) · @supabase/supabase-js 2 (Google sign-in and feedback, Phase 6a). Testing uses Vitest, React Testing Library and jsdom.

**OCR assets:** `scripts/copy-ocr-assets.mjs` runs before `dev` and `build` and copies the tesseract worker, WASM core and English data (`@tesseract.js-data/eng`, `4.0.0_best_int`) into `public/ocr/` (git-ignored). They are served from our own origin, so images never leave the device and no CDN is needed. Only `src/services/ocrService.js` imports `tesseract.js`, lazily, with `import()`.

**File reading:** only `src/services/documentService.js` imports `pdfjs-dist`, lazily, and loads its worker with `?url` so it works from a sub-path. Excel, Word, CSV and zip reading are in-house (`src/lib/`), with no spreadsheet or Office library. Files are read on the device and never uploaded.

**Photos and scanned pages:** `documentService.readImage` first tries `ocrService.recognizeTable`, which finds a ruled table (`lib/tableGrid.js`), cuts out each cell and reads them all in one OCR pass, after `lib/imageInk.js` has found the ink (against the paper around it, not a fixed level), levelled a tilted photo and evened out the lighting. Only when there is no ruled table does it fall back to `recognizeImage` (whole page), which enlarges small text (`textLineHeight`). Every step expects dark ink on light paper, so both readers draw the photo with `drawPage`, which turns a light-on-dark page (a dark-mode screenshot, `isLightOnDark`) round first. Image maths lives in `lib/` as pure functions on pixel arrays; only `ocrService` touches canvases. Test them with small synthetic masks, never with a user's photo: users' timetables are their data and stay out of the repository (`test/fixtures/examGrid.js` is made up). The dialog copies a photo into memory as soon as it is chosen (`documentService.loadPhoto`), because a phone can change or move the original; `ocrService.openImage` tries `createImageBitmap`, then an `<img>`, and otherwise throws a `PhotoError` (`lib/photoFile.js`) that says why (from the file's first bytes, never its name) and what to do. Show `PhotoError` messages as they are, without Try again.

**Accounts (Phase 6a):** only `src/services/authService.js` imports `@supabase/supabase-js`, lazily, and it is the only place that creates the client; `services/accountService.js` reads and writes the `profiles` and `feedback` tables through it. The Supabase URL and publishable key come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`config/supabase.js`). Without them `isAccountsEnabled()` is false and the app runs as a local, signed-out planner with no account UI and no Supabase download. Setup: `docs/accounts-setup.md`; tables and Row-Level Security: `supabase/schema.sql` (change both together). **Delete my account** (Settings, a Google Play requirement) calls `delete_my_account()` in `schema.sql`, a `security definer` function that deletes only `auth.uid()`'s login; every table references `auth.users` with `on delete cascade`, so a new table holding someone's data must too. `useAccount().deleteAccount` stops syncing first, then removes this device's planner and "Continue as" (`forgetAccount`). The public page `public/delete-account.html` explains it (linked from the privacy policy and the Play listing).

**Sync (Phase 6b):** signed in, each device keeps the planner in `localStorage` and the account keeps one copy in the `planners` table (one JSON row per account, own row only). `services/syncService.js` runs the syncs (download, merge, save here, upload with a `revision` check) and `services/cloudPlannerService.js` is the only module that touches `planners`. The merge rules are pure, in `lib/plannerSync.js`: newer `updatedAt` wins, `deletions` keeps removed ids for 180 days, `resetAt` marks Reset and Clear everything. So:
- Change the planner only through `updateDb`, `insertItem`, `patchItem` and `removeWhere`: they stamp changes and note deletions (`recordChanges`). `writeDb` is only for replacing the whole planner (seeding, migrating, reset); a reset must set `resetAt`.
- Every top-level array in the planner is a list of items with unique `id`s; every item has `updatedAt` (or, for append-only records, `occurredAt`/`unlockedAt`).
- `AppDataProvider` reloads when a sync or another tab changes the planner (`watchPlannerChanges`). Components read the sync state through `useAccount().syncStatus` and `syncNow`.
- Without the table (SQL not run) sync reports `not-set-up` and the app works as before.
- A page older than the version that last saved the account's planner stops syncing (`outdated`) and shows `SyncUpdateNotice` (`components/layout/`) on every page, with Reload page. Avoid causing it: see the schema rule under Data conventions.

**Reminders (21 Dec 2026):** a notification before each exam and event with a start time (and each class, if the account switches **Classes too** on), 10, 15, 30 (default) or 60 minutes before. The settings live in `profile.reminders` (`{ isOn, leadMinutes, includeClasses }`, read with `getReminderSettings`) and change only through `setReminderSettings` in `AppDataProvider`.
- **The list** is worked out on the device by `buildReminders` (`lib/reminders.js`, pure; keys `event:<id>@<date>` and `class:<id>@<date>`; classes four weeks ahead; 300 at most) and sent to `set_my_reminders` by `services/reminderService.js`: 3 s after a planner write, hourly and when turned on, only while `isOn` and only when the list changed. `AccountProvider` starts it with sync (`startReminders`) and stops it with sync.
- **This device:** only `services/pushService.js` touches the service worker, notification permission and the push subscription. `public/sw.js` handles `push` and `notificationclick` only: **never add a fetch handler or caching to it**, or deploys stop reaching people straight away (see Deployment). Signing out forgets this device first (`forgetThisDevice`); the last device turning off marks the account's reminders off.
- **Supabase:** the tables have no direct access; the app calls `push_public_key`, `save_push_subscription`, `forget_push_subscription`, `set_my_reminders` and `send_test_reminder` (signed in), and the job calls `claim_due_reminders`, `save_push_keys` and `forget_push_devices` with the job key that only the database (the `private` schema) and the cron job know. `supabase/functions/send-reminders/index.js` is plain JavaScript with no imports (Web Push with WebCrypto), runs in Deno and is tested in Node (`// @vitest-environment node`). Deploy it with JWT verification off. Setup: `docs/reminders-setup.md`.
- Without the setup (`RemindersNotSetUpError`, or no public key yet) the Settings card is hidden (`useReminders` status `'not-set-up'`). `getReminderMode` decides what the card offers: `'on'`, `'off'`, `'blocked'`, `'home-screen'` (iPhone outside the Home Screen) or `'unsupported'`.

**Dependency policy:** do not add a package when about 30 lines of our own code would do. These are not used: Redux, Zustand, Framer Motion, chart libraries, date-fns/dayjs, UI kits (MUI, shadcn, Chakra), axios, clsx and tailwind-merge. Proposing one needs a reason and the user's approval.

## Project structure

```
src/
  main.jsx         Providers (Toast → Account → AccountGate → AppData → AppRouter)
  AppRouter.jsx    Creates the browser router once the account gate opens
  routes.jsx       Route tree, shared by the app and tests
  index.css        Tailwind, theme tokens, keyframes
  config/          navigation.js: nav items, phases and planned-feature copy; supabase.js: env settings
  components/
    layout/        AppShell, SkyBackdrop, Sidebar, NavItemLink, MobileTopBar, MobileDrawer, PageHeader …
    ui/            Generic, app-agnostic primitives (Button, Card, Badge, ProgressBar, MenuButton, Switch, toast/ …)
    gamification/  XP, level and achievement visuals shared across features
    tasks/         Task UI shared by Dashboard and Tasks (TaskRow, TaskDialog, TaskCheckbox, PriorityFlag, PriorityPicker)
    capture/       AddMenu (type it in, photo, file) and the photo/file import dialog and review, used by four pages
    shopping/      Cart Compass item row, dialog, bought tick, priority picker and spend bar (Cart Compass page and dashboard card)
    expenses/      Burn Rate quick add, spend row, spend dialog, totals and Top 10 (Burn Rate page and dashboard card)
    timetable/     Class and event dialogs, DayPicker, NowMarker, category colours (Timetable, Schedule, Dashboard)
    feedback/      FeedbackButton (sidebar), FeedbackDialog, RatingInput (sidebar and Settings)
  features/<name>/ One folder per navigation area: <Name>Page.jsx + components/ + feature hooks
  features/account/ AccountGate, SignInScreen, OnboardingScreen (outside the router: no route links here)
  features/shared/ PlannedPage, NotFoundPage, RouteErrorPage
  state/           AppDataProvider, appReducer, appDataContext, AccountProvider, accountContext, hooks.js
  services/        Async data access. The ONLY place that touches storage
  data/            Seed/sample data (generated relative to "today")
  hooks/           Generic hooks (useNow, usePageTitle, useMediaQuery, useSwipe)
  lib/             Pure domain logic + tests next to it
  test/            setup.js, renderApp.jsx, fakeToday.js (pinToday), addMenu.js (chooseAdd), dashboard.js (showWholeDay, openDashboardTab), fixtures/
```

- A component used by **one** feature lives in that feature's folder. Move it to `components/` once a **second** feature needs it.
- Domain rules (XP amounts, level curve, streak maths, schedule placement) live **only** in `src/lib/`, as pure functions with unit tests next to them (`*.test.js`). `lib/` never imports React.
- Components read data through hooks in `state/hooks.js` and change it through `useAppActions()`. They never import `services/` or touch `localStorage` directly. The one exception is the capture dialog, which calls the device readers `documentService` and `ocrService` (they read files; they never store anything). Saving still goes through `importReviewedItems`.
- Service functions are `async`, even while backed by `localStorage`, so the Supabase swap in Phase 6 does not change call sites.
- New user-facing actions go in `AppDataProvider` (wrapped in `runExclusive`). Anything that changes XP must go through `applyXp` so the ledger, toasts and level-up checks stay consistent.
- **Fast-refresh rule:** a `.jsx` file exports components only. Put contexts (`createContext`), hooks and constants in separate `.js` files (see `components/ui/toast/` and `state/`).
- **Dialogs and forms:** use `Dialog` (native `<dialog>`, centred on desktop, bottom sheet on mobile) with `DialogBody` and `DialogFooter`, and `ConfirmDialog` for destructive confirmations. Build fields from `Field` + `TextInput`/`TextArea`/`SelectInput` (`components/ui/FormControls.jsx`), which wire labels, hints and errors for screen readers. Put the form in a child component keyed by the record id (`key={task?.id ?? 'new'}`) so it resets when reopened. Validate with a pure `validateXInput()` in `lib/` that returns `{ values, errors, isValid }`. An action returns a truthy result on success; close the dialog only then.
- **View state in the URL:** state worth sharing or keeping on refresh (a calendar's view and date, the dashboard's tab) goes in search params via `useSearchParams` with `replace: true`, validated with a pure `isX()` check that falls back to a default. See `features/schedule/useCalendarNavigation.js`.
- **Adding things:** every page that can add items uses `<AddMenu types={[…]} onSelect={…} />` (Task, Exam or event, Class, From a photo, From a file) rather than separate buttons. Imports are always reviewed: nothing is saved until the user confirms. The exceptions are Cart Compass and Burn Rate: shopping items and spends are not planner entries, so their pages and dashboard cards have their own **Add item** button, and Burn Rate's quick add (`QuickExpenseForm`: "chai 25" + Enter) with **Add spend** for a dated entry.
- **Account state:** components read the account through `useAccount()` (`status` is `'disabled'`, `'loading'`, `'signed-out'` or `'signed-in'`) and never import `authService`. Hide account-only UI (Sign out, Send feedback, Clear everything) unless `status === 'signed-in'`, so the local build has no dead controls. `AccountGate` keys the workspace by account id, and `openWorkspace` calls `selectStorageAccount(id)` before `AppDataProvider` mounts, so every service reads that account's planner. When the account has no planner on this device but has a saved profile, `openWorkspace` builds one from it, so the setup form is only for new accounts. **Every account's planner starts empty** (level 1, no XP), made only by `createAccountData`: never give an account the sample week or this browser's older planner. The sample week is for the local build without Supabase (Reset sample data in Settings shows only there). Never force Google's account list on an ordinary sign-in: `signIn({ loginHint })` for a known email, `signIn({ chooseAccount: true })` only to switch accounts.
- **Keyboard shortcuts** are single keys on `window`, ignored while typing (inputs, textareas, selects, contenteditable), while a dialog is open and when a modifier key is held. Show them with `aria-keyshortcuts` and in a button's `title`.
- **Dashboard layout:** the Today card comes first. Desktops (`DESKTOP_QUERY`, 1024px and up) then show every card in `DashboardGrid`: Your day beside Cart Compass, then This week and Burn Rate at full width (Burn Rate puts its latest spends beside the rest with a container query, `@container`/`@2xl:`). Phones and tablets show one card at a time under mini tabs (`DashboardTabs`; the list is `DASHBOARD_TABS` in `features/dashboard/dashboardTabs.js`, in the order the user drew: Your day, Cart Compass, This week, then Burn Rate, which the user added later), so the page needs little scrolling. The tab is kept in the URL (`/?tab=cart`, `useDashboardTab`, switched with `preventScrollReset` so the page stays put); arrow keys, Home, End and a sideways swipe move between tabs, and a swipe is ignored while a dialog is open. A new dashboard card needs a tab (or a place in one) and a spot in `DashboardGrid`. There is no Coming up card (removed by the user); dated items are on My Schedule and the Tasks page.
- Pages not built yet use `<PlannedPage navKey="…" />`. Their copy lives in `config/navigation.js`. While `isAvailable` is false the area is left out of the menu (`getMenuItems`, a section with nothing built has no heading), and anything for it elsewhere is wrapped in `isFeatureAvailable(key)`: the dashboard's Habits card, habits in today's rings and the week's habit stats (`habits`), the week's Goals (`goals`), and the latest badge and the level links to Achievements (`achievements`). Until habits ship, the rings show tasks only, beside the commitments and free time left today (`getRestOfDay`), and the week shows days with XP and the best day. When a page ships, set `isAvailable: true` and replace the route element; its parts come back by themselves (tests for them, with the switch on: `features/dashboard/DashboardLaterFeatures.test.jsx`).

## Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Component files | PascalCase `.jsx`, one component per file | `TaskList.jsx` |
| Page components | `<Feature>Page.jsx` | `HabitTrackerPage.jsx` |
| Hooks | `useCamelCase.js` or exported from `state/hooks.js` | `useXp` |
| Utilities and services | camelCase `.js` | `gamification.js`, `tasksService.js` |
| Constants | `UPPER_SNAKE_CASE` | `XP_BY_PRIORITY` |
| Folders | lowercase, single word where possible | `features/timetable` |
| Exports | **Named exports only** (no default exports) | `export function Card()` |
| Event handlers | `handleX` inside components, `onX` as props | `onToggle={handleToggle}` |
| Booleans | `is`/`has`/`can` prefix | `isCompleted` |

Spelling: UI copy uses **British English** ("organise", "colour"). Code identifiers use standard US spelling (`color`) to match CSS and libraries.

## Data conventions

- IDs come from `crypto.randomUUID()`. Every entity has `id`, `userId`, `createdAt` and `updatedAt`.
- Calendar dates are local `YYYY-MM-DD` strings. Times of day are `HH:mm`. Instants are ISO 8601 timestamps.
- Never store derived values (total XP, level, streak, goal %). Compute them in `lib/` from source data.
- XP is an **append-only ledger** (`XpEvent`). To reverse an award, append a negative entry. Never edit or delete entries.
- The `localStorage` key is `satsops:v1` when signed out (or with accounts off) and `satsops:v1:<accountId>` per signed-in account (`storageKeyFor`, chosen by `selectStorageAccount`). `satsops:theme` is a separate theme hint read by `index.html` before first paint; `satsops:auth` holds the Supabase session; `satsops:last-account` keeps only the email and name of the last account signed in here (for "Continue as …"). The data inside carries `schemaVersion` (now **4**: v4 added `deletions` and `resetAt` for sync). Data from a newer schema is never overwritten.
- **Schema changes and sync:** a device whose app is older than the planner's `schemaVersion` stops syncing until it reloads. So:
  - **Adding** a top-level list or an optional field does **not** bump the version. Add a new list to `ADDED_LISTS` in `services/appDataService.js` (filled in as `[]` on load), and give a new optional field its default where it is read (for example `getCurrency(profile)`). Older copies of the app carry lists and fields they don't know through sync untouched (`lib/plannerSync.js` merges every top-level list), so every device keeps syncing.
  - Bump `SCHEMA_VERSION` in `data/seed.js` and add a step to `MIGRATIONS` only when an older copy would misread the data (a rename or a reshaped item), with a test.
- **Cart Compass** (`shoppingItems`): `title`, `price` (each, in the profile's currency), `quantity` (1–999), `priority` (`'high'`, `'medium'` or `'low'`), `needBy` (date or `null`), `note` and `boughtOn` (date or `null`). A bought item shows under "Bought this week" for 7 days (`RECENT_PURCHASE_DAYS`), then only under Shopped. Totals are computed (`summariseShopping` in `lib/shopping.js`), never stored.
- **Burn Rate** (`expenses`): `title` (as typed, tidied by `tidyExpenseTitle`), `amount` (above 0, in the profile's currency), `spentOn` (a date, never in the future), `note` and `source` (`'manual'`; later `'sms'`). Spends add up **by name**, ignoring capitals and spaces (`expenseKey`); there are no categories. Read a quick entry only with `parseQuickExpense` (`lib/expenses.js`). Spending earns **no XP**. Totals, the Top 10 and the days are computed (`summariseSpending`, `getTopSpends`, `groupExpensesByDay`), never stored. The page keeps the month (`?month=YYYY-MM`, never a future month) and the Top 10's scope (`?top=all`) in the URL.
- **Money:** `profile.currency` is an ISO code (`CURRENCIES` in `lib/money.js`); a profile without it uses rupees (`getCurrency`). Show amounts with `formatMoney(amount, currency)` (Indian grouping for rupees, no decimals for whole amounts) and keep stored amounts to two decimals (`roundMoney`). Components get the currency from `useCurrency()`.
- Task priority is `1–4` (P1 urgent → P4 low).
- **Repeating tasks:** a task with `repeat` (`{ every: 'day' | 'weekday' }`, `{ every: 'week', daysOfWeek: [0–6] }` or `{ every: 'month', dayOfMonth }`, else `null`) is one stored item; `dueDate` is its first day and `completions` maps each date done to when it was ticked (`status` stays `'todo'`). Never store a copy per day. Read tasks for a date only through `lib/repeat.js` (`getTasksOnDate`, `getTaskListItems`): they return occurrence views (`occurrenceDate`, `dueDate` = that day, `startDate` = the first day, `status`/`completedAt` for that day, `isCarriedOver`, `isMissed`). Key lists with `taskKey(task)`; pass `task.occurrenceDate` to `toggleTask`; save edits with the stored task's id. XP for a day uses the source id `<task id>@<date>` (`occurrenceXpId`). The home screen shows today's occurrence, or yesterday's for one more day if it isn't done ("From yesterday"); one-time tasks stay overdue until done.
- One-off `events` have `type` `exam` or `event`; no `startTime` means all day. Deadlines are tasks.
- Weekly `fixedEvents` (classes, gym, shifts) run from `validFrom` (first day) to `validTo` (last day, or `null` for no end). One saved without `validFrom` (before the form had it, or imported) starts on the day it was added (`getFixedEventStart` in `lib/timetable.js`). Decide whether one is on a date with `getFixedEventsForDate`/`isFixedEventActiveOn`, never by weekday alone. A new one's first day defaults to the day being viewed (My Schedule) or today. The class dialog says when a class has no saved first day, so people can set the real one (past weeks then show). Removing one that has had sessions offers **Stop from today** first: it sets `validTo` (`getStopDay`: today if today's session has started, else yesterday) so past sessions stay on the calendar; **Remove completely** deletes it from every week, past ones too.
- Every task, event and fixed event has `source` (`'manual'`, `'photo'` or `'file'`) and `sourceFile` (the file name, or `null`). Re-upload comparison matches on `sourceFile` (`lib/importDiff.js`).

## Styling and UI rules

- Use Tailwind utilities with design tokens from `index.css`. No hard-coded hex values in components.
- Use **semantic tokens** for structure: `bg-canvas`, `bg-surface`, `bg-surface-muted`, `bg-surface-hover`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-muted`, `text-ink-subtle`, `shadow-card`, `shadow-raised`. They flip automatically in dark mode.
- Compose conditional classes with `cn()` from `lib/cn.js`.
- Use neutrals for structure, `brand-*` (indigo) for primary actions and active state, and `xp-*` (gold) **only** for XP, levels and achievements. Priority colours: P1 rose, P2 orange, P3 sky, P4 zinc (`components/tasks/priorityStyles.js`); Cart Compass uses the same for High, Medium and Low (`components/shopping/shoppingStyles.js`).
- Separate cards with 1px borders and a light shadow at most. Radius is 12px for cards and 8px for controls.
- **Sky backdrop:** `AppShell` puts `SkyBackdrop` behind every page: soft gradients and three slowly drifting lights whose colours follow the time of day (`lib/sky.js`, styles under `.sky` in `index.css`, light and dark per period). Keep cards solid (`bg-surface`) on top of it so contrast never depends on the sky.
- **Today card sky:** the dashboard's Today card draws a small landscape (`SkyScene`, styles under `.scene`): the sun or moon placed by `getCelestialPosition`, clouds, stars and hills. After sunset the card gets the `dark` class so its text uses the dark tokens; keep its dialogs **outside** the card so they keep the app's theme. Anything placed on the scene sits on a frosted panel (`bg-surface/60 backdrop-blur-md`) or uses the stronger muted text. Inside a `.dark` subtree use `--app-*` variables in CSS (for example `var(--app-surface)`), not `--color-*`, which are fixed at the root.
- **Menus and clipping:** never put `overflow-hidden` (or `isolate`) on a card that holds a `MenuButton`, or the menu is cut off or drawn under later content. Clip only the decorative layer (as `SkyScene` does), and give the card a z-index (`relative z-10`) if its menu must cover the cards below. `MenuButton` opens from the button's left edge when there is room to the right, otherwise from its right edge.
- Decorative motion (clouds, stars, aurora) is wrapped in `prefers-reduced-motion: no-preference` and only animates `transform` or `opacity`.
- Motion lasts 150–200ms with ease-out. Wrap any non-essential animation in `motion-safe:`.
- Every view must work in both light and dark themes. Semantic tokens handle most of it. Add `dark:` variants only for tinted colours (for example, `bg-brand-50 dark:bg-brand-500/10`).
- Build mobile-first. Breakpoints: drawer navigation below `md` (768px), icon rail from `md` to `lg`, full sidebar from `lg` (1024px).
- Accessibility: semantic elements, visible focus rings, `aria-label` on icon-only buttons, a 40×40px minimum touch target on mobile, and AA contrast.
- Import icons individually from `lucide-react`, at size 16 or 18, with the default stroke.
- Gamification must feel premium, never childish. Use no emoji in the core UI, no confetti by default, and thin progress bars.

## Testing

- Unit-test every `lib/` function (edge cases: level boundaries, negative XP, streak breaks across months).
- Integration tests render the whole app with `renderApp(path)` from `src/test/renderApp.jsx` (in-memory router + real providers). Query by role and accessible name, not by class or test ID.
- Each page needs a smoke test (it renders its `<h1>`). Each interactive widget needs an interaction test that checks the visible result, such as the XP total changing.
- Tests run in jsdom. `localStorage` is cleared and the theme is reset after each test (`src/test/setup.js`, which also stubs `scrollTo` and `<dialog>`'s `showModal`/`close`). `matchMedia` is always stubbed to match nothing, so tests get the **phone layout** and the light scheme; to test a wider layout, replace `window.matchMedia` in a `beforeEach` and restore it after (see `SchedulePage.test.jsx`).
- Tests that depend on the date call `pinToday()` from `src/test/fakeToday.js` at the top of the file (Friday 11 Dec 2026, 09:00; only `Date` is faked).
- Never run real OCR in unit tests: `vi.mock('…/services/ocrService.js')` and return text, e.g. `SAMPLE_EMAIL_TEXT` from `src/test/fixtures/sampleEmail.js`, which matches `public/samples/exam-email.png`. Check real OCR in the browser on that image.
- File imports run the real in-house readers in tests on real files: `public/samples/mba-timetable.xlsx`, `src/test/fixtures/revised-timetable.docx` (a revised version of it) and `weekly-routine.csv`. Read them with `readFileSync(new URL(…, import.meta.url))` inside a helper. PDF.js is checked in the browser, not in jsdom.
- Open the Add menu in tests with `chooseAdd('From a file')` from `src/test/addMenu.js`.
- The dashboard's "Your day" folds finished classes and shows only the next four items. When a test needs every item whatever the time (tests that use the real clock), call `showWholeDay()` from `src/test/dashboard.js`. Tests get the phone layout, where the dashboard shows one card per tab: open one with `await openDashboardTab('Cart Compass')` (same file). Inside a pinned file, `vi.setSystemTime(…)` before rendering tests another time of day.
- Accounts are off in tests (no Supabase env), so `renderApp` opens the app directly. To test the account flow, `vi.mock` `services/authService.js` (with `isAccountsEnabled: () => true`) and `services/accountService.js`; see `features/account/AccountGate.test.jsx`. To test sync, mock `services/cloudPlannerService.js` with an in-memory row per account that keeps the `revision` rule (see `services/syncService.test.js`). Never call real Supabase from a test. `setup.js` resets the storage account after each test. In the browser, stub Supabase with Playwright's `page.route` against a build made with a fake `VITE_SUPABASE_URL`.
- `setup.js` guards everything that needs a page, so a test file can run in Node with `// @vitest-environment node` (the Edge Function's tests). For reminders in the browser, launch Chromium with `channel: 'chromium'` (the headless shell always reports notifications as denied) and grant `notifications`. Chromium in the cloud environment can't reach Google's push service, so stand in for `PushManager.prototype.subscribe`/`getSubscription` with an init script; deliver a push to the real service worker with CDP `ServiceWorker.deliverPushMessage`.
- Visual check: run `npm run build && npx vite preview`, then use Playwright (pre-installed in the cloud environment, **not** a project dependency) to screenshot 390, 820 and 1440px widths in light and dark themes. Check for console errors and horizontal overflow on mobile.
  - The theme comes from the saved profile, not the browser's colour scheme: for dark screenshots set `profile.theme = 'dark'` in `satsops:v1` (and `satsops:theme`), then reload, and check `<html>` has the `dark` class.
  - Use `page.clock.install({ time })` to check the sky at dawn, day, dusk and night.
- Report failures honestly. Never weaken a test to make it pass.

## Deployment

- Pushing to `main` runs `.github/workflows/deploy.yml`: lint, tests, `npm run build` with `BASE_PATH=/<repo>/`, then GitHub Pages. A failed check means nothing is published.
- The app must work from a sub-path. Use `import.meta.env.BASE_URL` for files in `public/`, router links for pages, and never a hard-coded `/…` URL. `src/lib/routing.js` sets the router's basename (it also accepts the address in lower case). `404.html` is a copy of `index.html`, so deep links load the app.
- To check a sub-path build locally: `BASE_PATH=/SatsOps/ npm run build`, then serve `dist/` under `/SatsOps/`.
- Every deploy renames the code files, so a page opened before a deploy can't load the parts fetched on demand (the photo and PDF readers). Where an on-demand `import()` can fail, check `isOutdatedAppError` (`lib/appUpdate.js`) and offer **Reload page** instead of showing the raw browser error (see `CaptureDialog`).
- **Open pages follow each deploy, and only when there is a new one.** The build writes `version.json` (`{ "version": <commit id> }`, plugin in `vite.config.js`). `state/useAppUpdate.js` (used by `AppShell`) fetches it through `services/appVersionService.js`. When the app is **opened** or **brought back into view** and another build is live, it reloads straight away. A newer build found while the page is in use (every 5 minutes, on focus or back online) waits for a safe moment: another page opened, or the app out of sight. It never reloads while a `<dialog>` is open (an unsaved form), and only once per version per tab (`sessionStorage` `satsops:update-tried`); until then `AppUpdateNotice` offers **Reload now**. Checks are at least a minute apart, and focus and "back in view" share one check. The rules are pure (`isNewerBuild`, `shouldReloadForUpdate` in `lib/appUpdate.js`). Local builds (`dev`) never check. Keep every form inside a `Dialog`, so an update can never reload a page with unsaved typing.
- **Installable app:** `public/manifest.webmanifest` (relative URLs, so it works under `/SatsOps/`) and `public/icons/` (192 and 512 px, a maskable 512 px and Apple's 180 px: the user's logo on white, drawn from `docs/brand/satsops-mark.png` like `favicon.png`, the Android icons in `android/` and `src/assets/satsops-mark.png`, which `BrandMark` shows; full-bleed ones keep the mark inside the central safe circle) make the site installable (Chrome needs no service worker for that; `public/sw.js` exists for reminders only). `hooks/useInstallApp.js` keeps the browser's `beforeinstallprompt` offer from the start (imported in `main.jsx`) without cancelling Chrome's own install bar; Settings shows **Install the app** with an Install button only when the browser offers one, Share → Add to Home Screen on iPhone, the browser menu elsewhere, and nothing inside the installed app (`getInstallMode` in `lib/install.js`). The Google Play app (`android/`, a Trusted Web Activity made with Bubblewrap; see `docs/play-store.md`) opens this same site, so keep `start_url` and `scope` at the app's root. Website changes reach it with each deploy; a new upload to Play is only for its name, icon, colours or Android settings, with `appVersionCode` raised by one.
- The build also gets `SITE_URL` (absolute link-preview URLs in `index.html`, replaced by a small plugin in `vite.config.js`), `VITE_APP_VERSION` (the commit id, sent with feedback) and the two Supabase values. Only the Project URL and the **publishable** key may go in the workflow or the page. The reminders' VAPID public key comes from the database at run time (`push_public_key()`); the private key is made by the function and stays in the database's `private` schema, never in the repository.

## Git

- Commit messages use Conventional Commits: `feat(dashboard): add XP bar`, `fix(tasks): …`, `docs: …`, `chore: …`.
- Keep each commit to one logical change. Never commit `node_modules/`, `dist/` or `.env*`.
- Never commit, paste or log the Supabase `service_role`/secret key, the database password or the Google client secret. The client secret lives only in the Supabase dashboard.
- Never commit the Google Play upload key (`*.keystore`) or its password; `android/.gitignore` blocks them. The user keeps both.
