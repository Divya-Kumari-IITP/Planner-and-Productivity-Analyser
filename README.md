# FocusSpace — Timer & Study Sessions

A responsive study timer built with HTML, CSS and JavaScript. It is designed to sit inside a larger productivity website. **This module does not contain its own sign-in or sign-up screen.** It uses the existing signed-in session from the main dashboard and saves each student's study sessions to Supabase PostgreSQL.

## Features

- Uses the existing dashboard sign-in; no separate login, registration or sign-out controls here.
- Configurable countdown timer from 1 to 180 minutes.
- Start, pause, resume, finish and reset controls.
- Restores an unfinished timer in the same browser after a page refresh.
- Saves completed sessions to Supabase with subject, notes, start/end times and focused seconds.
- Shows recent study history with a delete option.
- Shows today's focus time, sessions in the last seven days, total study time and a seven-day activity chart.
- Row Level Security (RLS) ensures users can access only their own study records.

## Project files

```text
index.html
css/styles.css
js/config.js
js/supabase-client.js
js/app.js
supabase/schema.sql
README.md
.gitignore
```

## Important: how the dashboard sign-in is shared

This page does not show a separate sign-in form. The timer is visible and usable immediately, even when you open `index.html` for a local preview. If the main productivity dashboard has already signed the student in with **Supabase Auth**, this page reads that existing session and saves completed study sessions to the same Supabase database. Without a dashboard session, it saves completed sessions in this browser's local storage instead.

For the shared session to work:

1. The main dashboard and this module must use the **same Supabase project URL**.
2. Both must use the Supabase JavaScript v2 client and the same browser origin (for example, both pages hosted under the same website/domain).
3. The dashboard must sign in with `supabase.auth.signInWithPassword(...)` or another Supabase Auth method, so Supabase has a valid user session.
4. The dashboard should expose its existing client as `window.supabaseClient` if this module is loaded in the same page. If this module is a separate page on the same origin, the persisted Supabase session can be read by the client created here, provided it uses the same project.

If your dashboard uses a completely different login system (not Supabase Auth), this module cannot automatically read that login. In that case, connect the dashboard's authentication to Supabase Auth or adapt the backend design before using this module. Do not remove the database security policies to work around an authentication mismatch.

## 1. Create or choose the Supabase project

Use the **same Supabase project as your main productivity dashboard**. Do not create a separate project just for this module if the dashboard already uses Supabase.

1. Open [Supabase](https://supabase.com/).
2. Create a project if you do not already have one.
3. Open **SQL Editor → New query**.
4. Open `supabase/schema.sql` from this project, copy the complete SQL, paste it into the editor and click **Run**.
5. Open **Table Editor** and confirm that `study_sessions` exists.

The SQL enables Row Level Security and adds policies for viewing, inserting and deleting a user's own sessions. Every row is tied to the authenticated Supabase user through `user_id`. Keep RLS enabled. The SQL grants the authenticated role the table permissions needed by the Supabase Data API.

If the dashboard already created the `study_sessions` table, compare the existing schema before running this script. Do not create a second table with a different name for the same records.

## 2. Add the Supabase connection details

1. In Supabase, open the project's **Connect** panel or **Project Settings → API Keys**.
2. Copy the **Project URL** and **Publishable key** (legacy public `anon` key is also supported).
3. Open `js/config.js` and enter the same values that the main dashboard uses:

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "YOUR-PUBLISHABLE-KEY"
};
```

The publishable/anon key is intended for browser use when RLS is correctly configured. **Never put a Supabase secret key, database password or `service_role` key in HTML, JavaScript or GitHub.**

`js/supabase-client.js` reuses `window.supabaseClient` when it is already available. Otherwise, it creates a client using the project details in `js/config.js`.

## 3. Try the timer immediately (without dashboard sign-in)

1. Open `index.html` in your browser. The timer and its Start button should be visible immediately.
2. Enter a subject and set a short length, such as 1 minute.
3. Click **Start focus**. The timer should count down and show **Pause** and **Finish & save** while running.
4. Pause and resume the timer to check those controls.
5. Click **Finish & save**. Without a signed-in dashboard account, the record is saved in this browser only and appears in the history below.

Local preview records do not automatically upload to Supabase. They remain in the same browser profile on that device. To save records to the cloud, use the same-origin dashboard integration described below.

## 4. Add the module to your productivity website

You can use it as its own page under the same website (for example, `study-sessions.html`) or merge its main section into your dashboard.

For a separate page:

- Keep the `css`, `js` and `supabase` folders at the paths shown above.
- Make sure the dashboard and timer page are hosted on the same origin.
- Keep `js/config.js` pointed at the same Supabase project used by the dashboard.
- Sign in on the main dashboard first, then open the Timer & Study Sessions page.

If you load this module inside the same dashboard page rather than as a separate page, avoid loading a second Supabase SDK/client. Expose the existing client as `window.supabaseClient` and retain the matching HTML element IDs used by `index.html`.

## 5. Run the module locally

Use a local web server instead of opening `index.html` directly:

### Local preview (no sign-in needed)

You can double-click `index.html` and open it directly in your browser. The timer, Start, Pause, Resume, Finish and Reset controls will work. Completed sessions are saved in that browser's local storage, so they stay on the same device and browser profile.

### Full dashboard and Supabase integration

For cloud saving, run the project through a local web server rather than the `file://` address:

**VS Code Live Server**

1. Open the `timer-study-sessions` folder in Visual Studio Code.
2. Install the **Live Server** extension if needed.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Sign in through your main dashboard on the same local origin and Supabase project before using this module.

**Python (if installed)**

From the project folder, run:

```bash
python -m http.server 5500
```

Then visit `http://localhost:5500`. Your main dashboard must also be available on this same origin for the Supabase browser session to be shared. If it is running on another port or hostname, the browser treats that as a different origin.

An internet connection is required for Supabase cloud saving. The timer's local preview does not need Supabase to load.

## 6. Test the integration

1. Sign in through the main productivity dashboard.
2. Open the Timer & Study Sessions page on the same origin.
3. Confirm that the timer page opens without asking for another sign-in.
4. Enter a subject such as `Data Structures` and choose a short duration, such as 1 minute.
5. Start, pause, resume and finish a session.
6. Confirm that it appears under **Study session history**.
7. Refresh the page and confirm the saved session is still there.
8. Open Supabase **Table Editor → study_sessions** and confirm that a row was added with the current user's ID.
9. Sign out from the main dashboard. The timer page should return to its dashboard connection message and should not expose another sign-in form.
10. Sign in as a different test user through the main dashboard and confirm that the first user's sessions are not visible.

For a quick test, a one-minute timer is enough. The saved duration records actual focused seconds and excludes paused time.

## 7. Upload the project to GitHub

### Using the GitHub website

1. Sign in at [GitHub](https://github.com/).
2. Click **New repository** and name it `timer-study-sessions`.
3. Choose Public or Private according to your college's requirements.
4. Create the repository.
5. Choose **Add file → Upload files**.
6. Upload `index.html`, the `css`, `js` and `supabase` folders, `README.md` and `.gitignore`.
7. Use a commit message such as `Remove separate login and reuse dashboard session`.
8. Click **Commit changes**.

### Using Git on Windows

Open PowerShell or Git Bash in the project folder and run:

```bash
git init
git add .
git commit -m "Add timer and study sessions module"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/timer-study-sessions.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username and use the repository URL shown by GitHub.

## 8. Optional: host it with GitHub Pages

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select `main` and `/(root)`, then save.
5. When GitHub Pages publishes the site, copy the exact URL shown in the Pages settings.
6. Make sure the main dashboard and this module share the same origin if they depend on a browser-stored Supabase session. A GitHub Pages project URL and a separately hosted dashboard URL are different origins, so their sessions will not automatically be shared.
7. Configure the main dashboard's Supabase Auth redirect URLs for its actual hosted address.

GitHub Pages hosts only the static frontend. Supabase continues to provide authentication and database services.

## Notes and limitations

- An unfinished timer draft is stored in the same browser's local storage. With a signed-in dashboard account, completed sessions are saved in Supabase. Without a dashboard account, completed sessions are saved only in the current browser's local storage. Local preview sessions are not automatically transferred to Supabase.
- A browser-based timer can be affected by device shutdown or browser closure. The page uses timestamps to account for time spent in a background tab, but it cannot guarantee uninterrupted timing after the browser or device is stopped.
- Weekly and total summaries are calculated in the browser from the current user's saved sessions. For a much larger dataset, database-side aggregation and pagination would be a useful improvement.
- This is the Timer & Study Sessions module only. It is designed to connect to the larger productivity website.

## Troubleshooting

**The timer is visible but cloud saving is not active** — This is expected when you open the page without a dashboard login. Local preview sessions are saved in the browser. For cloud saving, sign in through the main dashboard and make sure both pages use the same Supabase project and browser origin.

**Sessions do not appear in Supabase** — Check the Project URL and publishable key in `js/config.js`, run `supabase/schema.sql`, and verify that the dashboard session uses Supabase Auth and the same browser origin. Use the same values as the dashboard and refresh the page.

**`relation study_sessions does not exist`** — Run `supabase/schema.sql` in the correct Supabase project's SQL Editor.

**Permission denied or an RLS error** — Check that the main dashboard has an active Supabase Auth session and that the complete SQL script was run. Do not solve this by disabling RLS or adding unrestricted public policies.

**The module works on its own but cannot see the dashboard login** — Confirm that both sites use the same project and exact origin (protocol, hostname and port). A login on `localhost:3000` is not automatically shared with `localhost:5500` or a different domain.
