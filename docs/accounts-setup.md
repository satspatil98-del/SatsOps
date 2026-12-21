# Setting up Google sign-in, feedback and sync

This guide turns on **Continue with Google**, **Send feedback** and **sync between devices** for the live link. It takes about 15 minutes in two websites: Supabase, which stores accounts and feedback, and Google Cloud, which provides the Google sign-in. Both are free at this size.

Until it is done, the live app works as before: no sign-in, sample data, everything kept in the browser.

**What you will hand over at the end:** two values, the **Project URL** and the **publishable key**. Both are public by design: they ship inside the web page, and the database rules (Row-Level Security) decide what anyone can read or write.

**Already set up sign-in before?** Run `supabase/schema.sql` again whenever this guide or the app asks: it adds what is new (sync, then **Delete my account**, then reminders) and keeps everything else. See [Turning on sync](#turning-on-sync), [Turning on Delete my account](#turning-on-delete-my-account) and, for reminders (which also need a small function), [reminders-setup.md](reminders-setup.md).

**Never share or commit:** the Supabase `service_role` / secret key, the database password, or the Google **client secret**. The client secret goes only into Supabase (step 3).

---

## 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com) and sign in (Continue with GitHub is quickest).
2. **New project.**
   - **Name:** `SatsOps`
   - **Database password:** generate one and keep it in your password manager. You won't need it for this.
   - **Region:** South Asia (Mumbai), closest to your friends.
   - Plan: Free.
3. Wait a minute or two while it sets up.

## 2. Copy the callback address

1. In the project, open **Authentication → Sign In / Providers**.
2. Click **Google**. Don't switch it on yet.
3. Copy the **Callback URL (for OAuth)**. It looks like `https://abcdefghijkl.supabase.co/auth/v1/callback`. You need it in the next step.

Leave this tab open.

## 3. Create the Google sign-in client

In a new tab, go to [console.cloud.google.com](https://console.cloud.google.com) and sign in with your Google account.

**a. Project**
1. Click the project picker at the top → **New project** → name it `SatsOps` → **Create**. Make sure it is selected.

**b. Consent screen (what your friends see)**
1. Search the top bar for **Google Auth Platform** and open it → **Get started**.
2. **App name:** `SatsOps`. **User support email:** your email. **Next.**
3. **Audience:** External. **Next.**
4. **Contact information:** your email. **Next**, tick the agreement, **Create**.
5. Open **Branding** and fill in **App domain** (Google won't let you publish the app without these):
   - **Application home page:** `https://satspatil98-del.github.io/SatsOps/`
   - **Application privacy policy link:** `https://satspatil98-del.github.io/SatsOps/privacy.html`
   - **Application terms of service link:** leave empty.
   - **Authorized domains** → Add domain: `satspatil98-del.github.io`, then Add domain again: your Supabase address without `https://`, e.g. `abcdefghijkl.supabase.co`.
   - **Save.**
6. Don't upload a logo: a logo makes Google review the app first, which can take days.

**c. Let anyone with a Google account sign in**
1. Open **Audience** → under Publishing status, **Publish app** → **Confirm**. It should now say **In production**.
   If **Publish app** is greyed out, the Branding page (step b5) is missing the home page, the privacy policy link or an authorized domain.
   Left in "Testing", only people you list by email could sign in.
   SatsOps asks only for name, email and profile picture, so Google doesn't need to verify it.

**d. Scopes**
1. Open **Data Access** → **Add or remove scopes**.
2. Tick `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `openid` → **Update** → **Save**.

**e. The client**
1. Open **Clients** → **Create client**.
2. **Application type:** Web application. **Name:** `SatsOps web`.
3. **Authorized JavaScript origins** → Add URI: `https://satspatil98-del.github.io`
   (Optional, only for running the app on your own computer: `http://localhost:5173`.)
4. **Authorized redirect URIs** → Add URI: paste the Supabase callback URL from step 2.
5. **Create.** Copy the **Client ID** and the **Client secret** straight away (or download the JSON). Google may not show the secret again; if you lose it, add a new secret to the same client.

## 4. Switch on Google in Supabase

Back in the Supabase tab (**Authentication → Sign In / Providers → Google**):

1. Turn on **Enable Sign in with Google**.
2. **Client IDs:** paste the Client ID. **Client Secret:** paste the client secret.
3. **Save.**

## 5. Tell Supabase where the app lives

**Authentication → URL Configuration:**

1. **Site URL:** `https://satspatil98-del.github.io/SatsOps/` → **Save changes**.
2. **Redirect URLs → Add URL:** `https://satspatil98-del.github.io/SatsOps/**` → **Save URLs**.
   (Optional, for your own computer: `http://localhost:5173/**`.)

The `**` lets sign-in return to whichever page someone opened, for example a shared link to `/SatsOps/schedule`.

## 6. Create the tables

1. Open **SQL Editor** → **New query**.
2. Open [`supabase/schema.sql`](../supabase/schema.sql) in this repository, copy all of it, paste it in and click **Run**. It should say "Success. No rows returned".

This creates three tables, `profiles`, `feedback` and `planners`, and the rules that protect them: each person can read and change only their own profile and planner, and can send feedback but never read anyone else's. You, as the project owner, see everything in the dashboard. Running it again is safe.

## 7. Send the two values

1. Click **Connect** at the top of the project (or **Project Settings → Data API**) and copy the **Project URL**: `https://abcdefghijkl.supabase.co`.
2. **Project Settings → API Keys:** copy the **Publishable key** (starts with `sb_publishable_`). If you only see the older tab, the **anon public** key works too.

Send both in the chat. They go into the deploy settings (`.github/workflows/deploy.yml`), the next push turns sign-in on, and you test it on your phone.

If you'd rather add them yourself: on GitHub, open the repository's **Settings → Secrets and variables → Actions → Variables** tab and add two **repository variables**, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Then **Actions → Deploy to GitHub Pages → Run workflow**.

---

## What your friends will see

1. They open the link and see **Continue with Google**.
2. Google asks them to choose an account only if more than one Google account is signed in on that phone or browser. The screen says *"to continue to abcdefghijkl.supabase.co"*: that is your Supabase address. A custom domain would change it, but that is a paid add-on and not needed for a preview.
3. A short setup screen, the first time only: name (filled in from Google), what they do, their course or role, when their day starts and ends. Every new account starts with an empty planner at level 1.
4. Their planner. **Send feedback** is in the sidebar and in Settings.

Coming back is quicker:
- **Same phone or browser:** the link opens their planner straight away; they stay signed in.
- **After signing out:** the sign-in screen shows **Continue as <their name>** and goes straight through Google. **Use another Google account** is there to switch.
- **A new phone or browser:** they sign in once, and the app recognises their email: no setup form, just a "Welcome back" note.

Each person's planner is the same on every phone and browser they sign in on: a change syncs to their account within a few seconds, and other devices pick it up when the app is opened, brought back into view, or within a minute while it is open. It also works offline: changes wait on the device and sync once it is back online. **Settings → Data → Sync** shows when it last synced and has a **Sync now** button.

## Turning on sync

If sign-in was set up before sync existed, the `planners` table is missing and **Settings → Sync** says **Not switched on**; the app keeps working, with each planner saved in its browser only. To turn sync on:

1. Supabase → **SQL Editor** → **New query**.
2. Paste all of [`supabase/schema.sql`](../supabase/schema.sql) again and click **Run**. It only adds what is missing ("Success. No rows returned").
3. Reload the app. The first sync on each device combines what that browser has with the account's copy, so everything added in either browser appears in both.

## Turning on Delete my account

Google Play requires that people can delete their account from inside the app. **Settings → Account → Delete my account** calls a small database function, `delete_my_account`, which deletes the signed-in person's own login; their profile, planner and feedback go with it. It can only ever delete the account that is signed in.

1. Supabase → **SQL Editor** → **New query**.
2. Paste all of [`supabase/schema.sql`](../supabase/schema.sql) again and click **Run** ("Success. No rows returned"). If it asks to confirm a "destructive operation", choose **Run this query**: that is the `drop policy if exists` lines, which put the same rules back.
3. To check it without deleting your own account: **Database → Functions** lists `delete_my_account`.

Until this is done, the button says "deleting accounts isn't switched on yet" and deletes nothing. The public page that explains deletion (needed for the Play Store listing) is `delete-account.html` on the live site.

## Reading sign-ups and feedback

- **Who signed up:** Supabase → **Table Editor → profiles** (name, email, occupation, course or role, day hours, when they last opened the app). **Authentication → Users** lists every Google account that signed in.
- **Planners:** **Table Editor → planners** holds each account's planner as one `data` value. You can see what people plan here (the privacy policy says so); please only open it to fix a problem someone reports.
- **Feedback:** **Table Editor → feedback** (rating 1–5, comment, page, device, app version).
- **Feedback with names:** in the **SQL Editor**, run:
  ```sql
  select f.created_at, p.name, p.email, f.rating, f.message, f.page, f.device
  from public.feedback f join public.profiles p on p.id = f.user_id
  order by f.created_at desc;
  ```
  Use the download button under the results to get a CSV for Excel or Google Sheets.
- **Deleting someone's account** (the privacy policy promises this on request): **Authentication → Users** → the ⋯ menu on their row → **Delete user**. Their profile, planner and feedback are deleted with it.

## If something goes wrong

| What you see | What to check |
|---|---|
| Google says **Error 400: redirect_uri_mismatch** | Step 3e: the redirect URI must be exactly the Supabase callback URL, with no extra spaces or slash |
| **Publish app** is greyed out ("complete your configuration on the Branding page") | Step 3b5: home page, privacy policy link and both authorized domains, then Save |
| Google says **Access blocked** or the app is "in testing" | Step 3c: Publish app, so it says In production |
| SatsOps says "Google sign-in isn't set up correctly yet" | Step 4 (Google switched on and saved) and step 5 (Site URL and Redirect URL) |
| After choosing an account you land on the Supabase page or a blank page | Step 5: the Redirect URL must end in `/SatsOps/**` |
| Setup screen says it couldn't save | Step 6: run `schema.sql` |
| **Settings → Sync** says **Not switched on** | Supabase says there is no `planners` table. Check **Table Editor** in the project the app uses (its address is the Project URL). If `planners` isn't listed, run `schema.sql` again ([Turning on sync](#turning-on-sync)); if the SQL Editor asks to confirm a "destructive operation" (the `drop policy if exists` lines), choose **Run this query**. If `planners` is listed, run `notify pgrst, 'reload schema';`. Then press **Sync now** |
| **Delete my account** says "deleting accounts isn't switched on yet" | Run `schema.sql` again ([Turning on Delete my account](#turning-on-delete-my-account)) |
| **Settings → Sync** says **Update needed** | A newer version of the app saved the planner: reload the page |
| Sign-in stopped working after a quiet week | Free Supabase projects pause after 7 days without use. Open the project in Supabase and click **Restore** |

## For developers: running with sign-in locally

Create `.env.local` (git-ignored) in the project folder:

```bash
VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Add `http://localhost:5173` to the Google client's JavaScript origins and `http://localhost:5173/**` to Supabase's Redirect URLs, then `npm run dev`. Without the file, the app runs without sign-in.
