# SatsOps on Google Play

The Android app is a **Trusted Web Activity (TWA)**: a small Android shell that opens the live website
(`https://satspatil98-del.github.io/SatsOps/`) full screen in Chrome. It was generated with
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) 1.28.1.

Why a TWA and not a native or WebView app:

- **Google sign-in keeps working.** Google blocks its sign-in page inside embedded WebViews; a TWA runs in real Chrome.
- **Every website deploy reaches the app straight away.** A new upload to Play is only needed to change the app's
  name, icon, colours or Android settings.
- **Nothing new to maintain.** The app has no code of its own beyond what Bubblewrap generates.

| | |
| --- | --- |
| Package name | `com.satsops.app` (permanent: it can never change once uploaded) |
| Version | 1.0.0 (version code 1) |
| Target | Android 16 (API 36), runs on Android 7.0 (API 24) and later |
| Android permissions | Notifications only, asked when the user turns reminders on (no location, camera or storage) |
| Android project | [`android/`](../android) |
| Store graphics | [`docs/play/`](play) |

## The upload key: keep it safe

Google Play needs every new version to be signed with the same **upload key**. It is a file called
`satsops-upload.keystore` with its password. **They are not in this repository, and must never be**: keep both in a
private place (for example a private Google Drive folder), and share them with no one.

- Upload key certificate SHA-256 (public, safe to share):
  `F8:F8:79:CA:9B:87:57:B9:7C:B8:C2:8D:19:0C:32:82:CF:19:5E:E3:B1:0D:11:BE:2D:0B:69:AE:B8:57:A1:6A`
- Play App Signing is on by default: Google re-signs the app for phones with its own **app signing key**. If the upload
  key is ever lost, Google can reset it from Play Console (Test and release → App integrity), so losing it is fixable,
  but slow.

## Linking the app to the website (Digital Asset Links)

Chrome hides its address bar only when the website confirms it owns the app. That confirmation is a file Chrome reads
from the **root** of the domain, not from `/SatsOps/`:

`https://satspatil98-del.github.io/.well-known/assetlinks.json`

It is served by a second, tiny public repository named **`satspatil98-del.github.io`** (GitHub Pages serves a repository
with that exact name at the root). It needs three files:

- `.nojekyll`: empty. Without it GitHub Pages skips folders whose names start with a dot.
- `index.html`: sends anyone who opens the root address on to `/SatsOps/`.
- `.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.satsops.app",
      "sha256_cert_fingerprints": [
        "F8:F8:79:CA:9B:87:57:B9:7C:B8:C2:8D:19:0C:32:82:CF:19:5E:E3:B1:0D:11:BE:2D:0B:69:AE:B8:57:A1:6A",
        "<Play app signing key SHA-256, added after the first upload>"
      ]
    }
  }
]
```

After the first upload to Play Console, open **Test and release → App integrity → App signing**, copy the
**App signing key certificate SHA-256** and add it to the list above. The upload key fingerprint stays too, so a copy
installed straight from the APK also opens without an address bar. Until both are in place the app still works, but
shows a thin address bar at the top.

To check it: open `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://satspatil98-del.github.io&relation=delegate_permission/common.handle_all_urls`
and look for `com.satsops.app` in the answer.

## Making a new version of the app

Only needed to change the app's name, icon, colours or Android settings. Website changes need nothing here.

Needs: Node.js, **JDK 17** (Bubblewrap checks for exactly 17) and the Android SDK (Bubblewrap offers to download it on
first run). Put `satsops-upload.keystore` in `android/` (it is ignored by git there).

```bash
cd android
```

```bash
npx @bubblewrap/cli@1.28.1 update
```

`update` reads `twa-manifest.json`, downloads the icons from the live site, regenerates the project and raises the
version code by one (Play refuses a version code it has seen before).

```bash
npx @bubblewrap/cli@1.28.1 build
```

`build` asks for the keystore password and writes `app-release-bundle.aab` (upload this to Play) and
`app-release-signed.apk` (to install by hand on a phone for a quick check).

How version 1.0.0 was built: the same Bubblewrap template, generated from `twa-manifest.json` with the icons taken from
a local copy of the built site, then `./gradlew bundleRelease assembleRelease` on JDK 17, the bundle signed with
`jarsigner` and the APK aligned with `zipalign` and signed with `apksigner`. `aapt2 dump badging` confirms package
`com.satsops.app`, version code 1 and target SDK 36. It was built again on 19 December with the new logo, and on
21 December with notifications switched on for reminders (same version code both times, as nothing had been uploaded
yet); give `apksigner` the password file once (`--ks-pass` only), as it reads a file named twice line by line.

**Notifications (reminders):** `enableNotifications` is `true` in `twa-manifest.json`, so the app passes the website's
reminders to Android as its own notifications, with the white SatsOps mark (`ic_notification_icon`, drawn from
`icons/icon-monochrome-512.png`) in the status bar. It adds the `POST_NOTIFICATIONS` permission, which Android 13 and
later ask about only when someone taps **Turn on** under Settings → Reminders. `aapt2 dump badging` lists it.

## Store listing

**App name** (max 30): `SatsOps`

**Short description** (max 80, this one is 79):

> Plan classes, exams, tasks, shopping and spending in one calm planner. Earn XP.

**Full description** (max 4,000):

> SatsOps is a calm planner for students and busy people. Your classes, exams, tasks, events, shopping and spending
> live in one place, with the free time in between easy to see.
>
> YOUR DAY AT A GLANCE
> • The home screen shows what is on now, what is next and what is still to do today.
> • A progress ring shows how much of the day you have done.
>
> ONE CALENDAR FOR EVERYTHING
> • Day, week and month views for classes, exams, events and planned tasks.
> • Add your weekly timetable once and every class repeats each week, from its first day to its last.
> • Read a timetable from a photo, PDF, Word or Excel file. Photos and files are read on your phone and never
>   uploaded.
>
> TASKS THAT KEEP UP WITH YOU
> • Priorities, categories, due dates and time estimates.
> • Repeating tasks for every day, every week or every month.
> • Overdue work is easy to spot and easy to clear.
>
> XP AND LEVELS
> • Earn XP for every task you complete and watch your level grow, starting from level 1.
>
> CART COMPASS
> • A shopping list sorted by priority that shows what everything will cost, so the things that matter are bought
>   first.
>
> BURN RATE
> • Note what you spend in one line, like "chai 25", and see today's, this week's and this month's spending.
> • A Top 10 of your biggest spends shows where your money really goes.
>
> ON EVERY DEVICE
> • Sign in with Google and your planner is the same on your phone, tablet and laptop.
> • Light and dark themes.
>
> PRIVATE BY DESIGN
> • No ads, no tracking, no analytics tools.
> • Delete your account and everything in it from Settings at any time.
>
> SatsOps is a new app and grows with your feedback: use Send feedback in Settings to tell us what to improve.

**Category:** Productivity. **Tags:** Productivity, Education, Calendar, To-do list, Planner (choose up to 5 that
Play Console offers).

**Contact details:** an email address is required and is shown on the store page. Use a dedicated address, not a
personal one. Website: `https://satspatil98-del.github.io/SatsOps/`.

**Graphics** (all in [`docs/play/`](play)):

| File | Play Console field | Rule it meets |
| --- | --- | --- |
| `play-icon-512.png` | App icon | 512 × 512, 32-bit PNG with alpha |
| `feature-graphic-1024x500.png` | Feature graphic | 1024 × 500, no transparency |
| `1-dashboard.png` … `7-burn-rate.png` | Phone screenshots | 7 of the 2–8 allowed, 1080 × 1920 |

The screenshots show the made-up sample week (Aarav, Monday 21 December 2026), never anyone's real planner. They are
made by a script that opens a local copy of the built site at 360 × 640 and 3× scale.

**Release notes for 1.0.0:** `The first version of SatsOps on Google Play.`

## Policy answers in Play Console (App content)

| Section | Answer |
| --- | --- |
| Privacy policy | `https://satspatil98-del.github.io/SatsOps/privacy.html` |
| App access | All or some functionality is restricted. Instructions: "Sign in with any Google account and fill in the short setup form. A new account starts with an empty planner at level 1: use *Add* on the home screen to add a task, class or exam, and tick a task to earn XP." |
| Ads | No, the app has no ads |
| Content rating | Category: Utility, productivity, communication or other. No violence, sexual content, bad language, drugs, gambling or user-to-user interaction; no location sharing; no purchases. Expected rating: Everyone / 3+ |
| Target audience | 18 and over (keeps it out of Google's Families programme) |
| News app | No |
| Government app | No |
| Financial features | None of the listed financial products or services. Cart Compass is a shopping list and Burn Rate is a spending diary the user types in: no payments, banking, loans, investing or advice, and no bank connection. If the form asks, it is a personal budgeting / expense note-taking tool |
| Health | None |
| Advertising ID | No, the app does not use it |
| Account deletion | Yes, in the app (Settings → Account → Delete account…) and at `https://satspatil98-del.github.io/SatsOps/delete-account.html` |

### Data safety

- Does the app collect or share any of the required user data types? **Yes**
- Is all user data encrypted in transit? **Yes** (HTTPS only)
- Can users ask for their data to be deleted? **Yes** (the deletion link above)
- Is any data **shared** with third parties? **No.** Supabase (database) and GitHub Pages (hosting) process data on
  SatsOps' behalf as service providers, which Google does not count as sharing. Reminders travel through the phone's
  own push service (Google's, for Chrome), encrypted so it can't read them.
- Reminders' titles, times and places are part of the planner row above (App functionality).

| Data type | Collected | Required or optional | Purposes |
| --- | --- | --- | --- |
| Personal info → Name | Yes | Required | App functionality, Account management |
| Personal info → Email address | Yes | Required | Account management |
| Personal info → User IDs | Yes | Required | Account management |
| Personal info → Other info (setup answers: occupation, course or role, day start and end, time zone; Google profile photo link) | Yes | Required | App functionality, Personalization |
| App activity → Other user-generated content (the planner: classes, exams, tasks, events, XP, shopping list) | Yes | Required | App functionality |
| Financial info → Purchase history (Burn Rate: what the user notes they spent, the amount, the day and a note) | Yes | Optional | App functionality |
| Device or other IDs (reminders: the notification address the browser gives each device that turns reminders on) | Yes | Optional | App functionality |
| App activity → App interactions (time of the last visit) | Yes | Required | Analytics |
| App activity → Other user-generated content (feedback: rating, comment, page, device type, app version) | Yes | Optional | App functionality, Analytics |
| Photos and videos, Files and docs | **No**: read on the phone only, never uploaded | | |
| Location, contacts, messages (SMS is never read), other financial info (no card or bank details, no credit score), health, audio, the phone's calendar, web history, crash logs | No | | |

## Getting from upload to the store

New personal developer accounts must run a **closed test** before they can publish:

1. **Create the developer account** at Play Console: $25 once, plus identity and phone verification.
2. **Create the app**: name SatsOps, App, Free. Fill in the store listing and every App content section above.
3. **Closed testing**: create a track, add a list of **at least 12 testers** (aim for 15–20 Gmail addresses, as some
   drop out), upload `satsops-1.0.0.aab` and send it for review.
4. **Testers opt in** through the link Play Console gives, install SatsOps from Google Play and keep it for
   **14 days in a row**. Ask them to open it a few times and send feedback from Settings.
5. **Add the Play app signing fingerprint** to `assetlinks.json` as soon as the first upload is accepted.
6. **Apply for production** (Dashboard). Google asks how testing went; production review then usually takes a few days.
