# Turning on reminders

Reminders send a notification to your phone or computer before each exam, event and meeting (30 minutes before unless you choose 10, 15 or 60 minutes), and before classes if you switch that on. They arrive even when SatsOps is closed.

It takes about 10 minutes, all in the Supabase dashboard of the project the app already uses. Nothing changes in GitHub, and there's no new key to copy anywhere.

**Until it's done,** the app works as before and the **Reminders** card in Settings stays hidden.

**How it works:**
1. Each device that turns reminders on gets a private notification address from its browser (Google's, Apple's or Mozilla's push service).
2. The app sends the account the list of upcoming reminders whenever the planner changes.
3. Every minute, a small job in the database calls the `send-reminders` function. It sends whatever is due, encrypted so the push service can't read it.

---

## 1. Run the database part

1. Supabase → **SQL Editor** → **New query**.
2. Paste all of [`supabase/schema.sql`](../supabase/schema.sql) and click **Run**.
   - It adds the reminder tables and functions and switches on two Supabase extensions: `pg_cron` (runs the job every minute) and `pg_net` (lets the job call the function).
   - It keeps everything that's already there.
3. If it asks to confirm a "destructive operation", choose **Run this query**. That warning is about the `drop policy if exists` lines, which put the same rules back.
4. You should see "Success". If the error mentions `pg_cron` or `pg_net`, open **Database → Extensions**, switch on **pg_cron** and **pg_net**, then run the query again.

The job is already pointed at this project's address (`https://awdwweulrafzadpaddhp.supabase.co`). If you ever move SatsOps to another Supabase project, change that address and the publishable key at the end of `schema.sql` first.

## 2. Add the send-reminders function

1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Name it exactly **`send-reminders`**.
3. Delete the sample code in the editor, then paste all of [`supabase/functions/send-reminders/index.js`](../supabase/functions/send-reminders/index.js) in its place. The file in the editor is called `index.ts`; that's fine.
4. Click **Deploy function**.
5. Open the function's **Details** (or **Settings**) and turn **off** JWT verification. Depending on the dashboard, it's called **Verify JWT with legacy secret** or **Enforce JWT Verification**. Save.
   - This is needed because the job proves who it is with its own secret job key, which only the database knows.
   - Without that key the function refuses with "Missing job key", so nobody else can use it.

## 3. Check it

1. Wait a minute. On its first run the function makes the key pair that signs every notification and saves it in the database.
2. Under **Edge Functions → send-reminders → Invocations** (or **Logs**), there should be a call every minute with status **200**.
3. Open SatsOps and sign in → **Settings**. The **Reminders** card is there now (reload the page if it was already open).
4. Tap **Turn on** and allow notifications when the browser asks.
5. Tap **Send a test**. A notification titled "SatsOps reminders work" arrives within a minute.

## On each device

| Device | What to do |
|---|---|
| Android (Chrome, or the installed app) | Settings → Reminders → **Turn on**, then allow notifications |
| Windows, Mac, Linux (Chrome, Edge, Firefox) | The same. The browser needs to be running (it can be in the background) |
| Mac (Safari) | The same, on macOS 13 (Ventura) or later |
| iPhone and iPad | Only from the Home Screen (iOS 16.4 or later). In Safari tap **Share → Add to Home Screen**, open SatsOps from the new icon, then **Turn on**. The card explains this |
| Google Play app | Needs the version with notifications switched on (see `docs/play-store.md`). Until then, use Chrome or the installed website |

Reminders are per device: turn them on on each phone or computer that should get them. **When** and **Classes too** are shared by every device of the account.

Signing out of a device stops its reminders. Deleting the account deletes every device and reminder with it.

## What's stored

- **For each device with reminders on:** its notification address and the two keys that encrypt messages for it.
- **For each upcoming reminder:** the title, time and place of the exam, event or class, and when to send it. Classes are only listed for the next four weeks.
- **Clean-up:** sent reminders are deleted after two days. A device the push service no longer knows is removed by itself.
- **The signing keys:** kept in a private part of the database that the app and the Data API can't read.

## If something's wrong

| What you see | What to do |
|---|---|
| No **Reminders** card in Settings | Step 1 or 2 isn't done yet, or the function hasn't run once. Check **Invocations** for 200s, wait a minute and reload the app |
| Invocations show **401** | JWT verification is still on (step 2.5), or the function was given a different name. It must be `send-reminders` |
| No invocations at all | In the **SQL Editor** run `select * from cron.job;`. It should list `satsops-send-reminders`. If it doesn't, run `schema.sql` again. Then run `select status_code, content from net._http_response order by created desc limit 5;` to see what the function answered |
| The card says notifications are blocked | Allow notifications for the SatsOps site in the browser's site settings, then reload |
| **Send a test** works but nothing arrives | Check the phone's notification settings for Chrome (or SatsOps) and that Do Not Disturb is off. On a computer, the browser has to be running |
| Reminders stopped after a quiet week | Free Supabase projects pause after 7 days without use. Open the project in Supabase and click **Restore** |
