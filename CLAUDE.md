# CLAUDE.md: SatsOps development conventions

SatsOps is a lifestyle-planning web app with tasks, a fixed timetable, generated daily schedules, habits, goals, XP, levels and achievements. Read `PROJECT_CONTEXT.md` first: it holds the vision, the decisions, the roadmap and the current status.

## Working agreement

1. **Build in phases.** Only work on the current phase in `PROJECT_CONTEXT.md` §7. Do not start a later phase without the user's approval.
2. **Explain before building.** Before any major architectural change (a new dependency, a new state pattern, a new folder or layer), explain it and get approval first.
3. **No dead UI.** Every button, link and control must do something real. If a feature is not built yet, show a calm "coming in Phase N" state with no fake controls.
4. **No premature backend.** No Supabase, APIs or network data until Phase 6. All data goes through `src/services/`.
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

React 19 · Vite 8 · JavaScript (no TypeScript) · Tailwind CSS 4 (`@tailwindcss/vite`) · React Router 8 (`react-router`, data mode) · lucide-react · Inter Variable (`@fontsource-variable/inter`) · tesseract.js 7 (in-browser OCR for photos and scanned pages) · pdfjs-dist 6 (PDF text and layout). Testing uses Vitest, React Testing Library and jsdom.

**OCR assets:** `scripts/copy-ocr-assets.mjs` runs before `dev` and `build` and copies the tesseract worker, WASM core and English data (`@tesseract.js-data/eng`, `4.0.0_best_int`) into `public/ocr/` (git-ignored). They are served from our own origin, so images never leave the device and no CDN is needed. Only `src/services/ocrService.js` imports `tesseract.js`, lazily, with `import()`.

**File reading:** only `src/services/documentService.js` imports `pdfjs-dist`, lazily, and loads its worker with `?url` so it works from a sub-path. Excel, Word, CSV and zip reading are in-house (`src/lib/`), with no spreadsheet or Office library. Files are read on the device and never uploaded.

**Dependency policy:** do not add a package when about 30 lines of our own code would do. These are not used: Redux, Zustand, Framer Motion, chart libraries, date-fns/dayjs, UI kits (MUI, shadcn, Chakra), axios, clsx and tailwind-merge. Proposing one needs a reason and the user's approval.

## Project structure

```
src/
  main.jsx         Providers (Toast → AppData → Router)
  routes.jsx       Route tree, shared by the app and tests
  index.css        Tailwind, theme tokens, keyframes
  config/          navigation.js: nav items, phases and planned-feature copy
  components/
    layout/        AppShell, Sidebar, NavItemLink, MobileTopBar, MobileDrawer, PageHeader …
    ui/            Generic, app-agnostic primitives (Button, Card, Badge, ProgressBar, MenuButton, toast/ …)
    gamification/  XP, level and achievement visuals shared across features
    tasks/         Task UI shared by Dashboard and Tasks (TaskRow, TaskDialog, TaskCheckbox, PriorityFlag, PriorityPicker)
    capture/       AddMenu (type it in, photo, file) and the photo/file import dialog and review, used by four pages
    timetable/     Class and event dialogs, DayPicker, NowMarker, category colours (Timetable, Schedule, Dashboard)
  features/<name>/ One folder per navigation area: <Name>Page.jsx + components/ + feature hooks
  features/shared/ PlannedPage, NotFoundPage, RouteErrorPage
  state/           AppDataProvider, appReducer, appDataContext, hooks.js
  services/        Async data access. The ONLY place that touches storage
  data/            Seed/sample data (generated relative to "today")
  hooks/           Generic hooks (useNow, usePageTitle, useMediaQuery, useSwipe)
  lib/             Pure domain logic + tests next to it
  test/            setup.js, renderApp.jsx, fakeToday.js (pinToday), addMenu.js (chooseAdd), fixtures/
```

- A component used by **one** feature lives in that feature's folder. Move it to `components/` once a **second** feature needs it.
- Domain rules (XP amounts, level curve, streak maths, schedule placement) live **only** in `src/lib/`, as pure functions with unit tests next to them (`*.test.js`). `lib/` never imports React.
- Components read data through hooks in `state/hooks.js` and change it through `useAppActions()`. They never import `services/` or touch `localStorage` directly. The one exception is the capture dialog, which calls the device readers `documentService` and `ocrService` (they read files; they never store anything). Saving still goes through `importReviewedItems`.
- Service functions are `async`, even while backed by `localStorage`, so the Supabase swap in Phase 6 does not change call sites.
- New user-facing actions go in `AppDataProvider` (wrapped in `runExclusive`). Anything that changes XP must go through `applyXp` so the ledger, toasts and level-up checks stay consistent.
- **Fast-refresh rule:** a `.jsx` file exports components only. Put contexts (`createContext`), hooks and constants in separate `.js` files (see `components/ui/toast/` and `state/`).
- **Dialogs and forms:** use `Dialog` (native `<dialog>`, centred on desktop, bottom sheet on mobile) with `DialogBody` and `DialogFooter`, and `ConfirmDialog` for destructive confirmations. Build fields from `Field` + `TextInput`/`TextArea`/`SelectInput` (`components/ui/FormControls.jsx`), which wire labels, hints and errors for screen readers. Put the form in a child component keyed by the record id (`key={task?.id ?? 'new'}`) so it resets when reopened. Validate with a pure `validateXInput()` in `lib/` that returns `{ values, errors, isValid }`. An action returns a truthy result on success; close the dialog only then.
- **View state in the URL:** state worth sharing or keeping on refresh (a calendar's view and date) goes in search params via `useSearchParams` with `replace: true`, validated with a pure `isX()` check that falls back to a default. See `features/schedule/useCalendarNavigation.js`.
- **Adding things:** every page that can add items uses `<AddMenu types={[…]} onSelect={…} />` (Task, Exam or event, Class, From a photo, From a file) rather than separate buttons. Imports are always reviewed: nothing is saved until the user confirms.
- **Keyboard shortcuts** are single keys on `window`, ignored while typing (inputs, textareas, selects, contenteditable), while a dialog is open and when a modifier key is held. Show them with `aria-keyshortcuts` and in a button's `title`.
- Pages not built yet use `<PlannedPage navKey="…" />`. Their copy lives in `config/navigation.js`. When a page ships, set `isAvailable: true` and replace the route element.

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
- The `localStorage` key is `satsops:v1`; the data inside carries `schemaVersion` (now **3**). When the shape changes, bump `SCHEMA_VERSION` in `data/seed.js` and add a step to `MIGRATIONS` in `services/appDataService.js`, with a test. Data from a newer schema is never overwritten.
- Task priority is `1–4` (P1 urgent → P4 low).
- One-off `events` have `type` `exam` or `event`; no `startTime` means all day. Deadlines are tasks.
- Every task, event and fixed event has `source` (`'manual'`, `'photo'` or `'file'`) and `sourceFile` (the file name, or `null`). Re-upload comparison matches on `sourceFile` (`lib/importDiff.js`).

## Styling and UI rules

- Use Tailwind utilities with design tokens from `index.css`. No hard-coded hex values in components.
- Use **semantic tokens** for structure: `bg-canvas`, `bg-surface`, `bg-surface-muted`, `bg-surface-hover`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-muted`, `text-ink-subtle`, `shadow-card`, `shadow-raised`. They flip automatically in dark mode.
- Compose conditional classes with `cn()` from `lib/cn.js`.
- Use neutrals for structure, `brand-*` (indigo) for primary actions and active state, and `xp-*` (gold) **only** for XP, levels and achievements. Priority colours: P1 rose, P2 orange, P3 sky, P4 zinc (`components/tasks/priorityStyles.js`).
- Separate cards with 1px borders and a light shadow at most. Radius is 12px for cards and 8px for controls.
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
- Visual check: run `npm run build && npx vite preview`, then use Playwright (pre-installed in the cloud environment, **not** a project dependency) to screenshot 390, 820 and 1440px widths in light and dark themes. Check for console errors and horizontal overflow on mobile.
- Report failures honestly. Never weaken a test to make it pass.

## Deployment

- Pushing to `main` runs `.github/workflows/deploy.yml`: lint, tests, `npm run build` with `BASE_PATH=/<repo>/`, then GitHub Pages. A failed check means nothing is published.
- The app must work from a sub-path. Use `import.meta.env.BASE_URL` for files in `public/`, router links for pages, and never a hard-coded `/…` URL. `src/lib/routing.js` sets the router's basename (it also accepts the address in lower case). `404.html` is a copy of `index.html`, so deep links load the app.
- To check a sub-path build locally: `BASE_PATH=/SatsOps/ npm run build`, then serve `dist/` under `/SatsOps/`.

## Git

- Commit messages use Conventional Commits: `feat(dashboard): add XP bar`, `fix(tasks): …`, `docs: …`, `chore: …`.
- Keep each commit to one logical change. Never commit `node_modules/`, `dist/` or `.env*`.
