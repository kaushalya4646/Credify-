# End-to-end suites

Browser tests that drive the real app in headless Chrome and check the database directly.

| Suite | Covers |
| --- | --- |
| `admin-my-settings.test.js` | The admin My Settings page (`/admin/my-settings`): the link in every admin page's sidebar and the profile menu, Light / Dark / System applying at once and persisting across reloads, sign-ins and the first paint, the setting being per admin account (checked with a temporary second admin, deleted afterwards), the notification switches, System Settings staying platform-only, and a dark-mode contrast scan of the page. |
| `maintenance-page.test.js` | The maintenance page (`/maintenance`) and its optional "estimated back online" time: the estimate API (validation, admin-only, scheduled vs on), the admin controls on System Settings, signed-in candidates and recruiters sent to the page when maintenance starts, the live countdown, "We'll be back online shortly" once it passes, clearing it, sign-in attempts and anonymous visitors during maintenance, and the page switching to "back online" when it's turned off. Takes about 3 minutes (it waits for real countdowns). |
| `maintenance-popup.test.js` | The warning shown before scheduled maintenance: the red countdown banner and the dismissible popup. When it appears (candidates and recruiters, not admins), its message, accessibility (alert dialog, labelled and focused close button) and live countdown, the red styling, closing it with ×, "OK, got it" and Escape, staying closed across reloads, pages and polls (remembered per tab, per scheduled start time), showing again for a new schedule and in a new tab, and an open popup not stopping the sign-out when maintenance starts. Takes about 2 minutes. |
| `maintenance-restart.test.js` | Scheduled maintenance across backend restarts (like `pm2 restart`), API only: restarted mid-countdown, the new process picks up the stored start time and turns maintenance on at that time with no requests made; down when the time passes, it doesn't start while down and starts straight away on startup. Starts its own backend on `E2E_RESTART_PORT` (default 5057) so it can stop and start it. It shares the database with your running backend, which only starts a due schedule when it gets a request, so keep app tabs closed while it runs. |
| `maintenance-schedule.test.js` | Scheduled maintenance against the running backend and app: the schedule API (10 seconds to 12 hours, validation, admin-only, one at a time, cancelling), cancelling before the countdown ends, the automatic start locking people out exactly like turning maintenance on by hand, the backstop that starts it on the next request if its timer is lost, and in the browser the admin's schedule form, countdown and cancel, the candidate's and recruiter's countdown banners, both being sent to `/maintenance` when it starts, and turning it off again (including the confirmation step). Takes about 2 minutes. |
| `maintenance-tabs.test.js` | Two tabs of one signed-in candidate (a shared session): both end up on `/maintenance` with the estimate when it starts; outside maintenance, signing out in one tab still sends the other to the login page with "signed out in another tab". |
| `personal-settings.test.js` | The personal Settings page (`/settings`) for candidate, recruiter and admin: the settings API, name and notification preferences, password change confirmed by an emailed code, and Light / Dark / System themes across pages. |
| `profile-photo-contact.test.js` | Profile pictures and contact details. API: picture uploads (JPG, PNG and WebP accepted and checked by their first bytes; GIFs, disguised files, files over 2 MB, a missing file and the wrong form field refused), replacing a picture deleting the old file, removing it, the picture being served from `/uploads` and returned by sign-in, `/api/auth/me`, the recruiter's candidate search and profile and the admin user list; phone, LinkedIn and GitHub for candidates and recruiters (saving, link rules, clearing) and refused for admins. Browser, on the candidate, recruiter and admin profile pages: the in-page type check (a refused file doesn't open the crop screen), the crop screen (a square crop area and zoom slider; Cancel, Escape and a click outside upload nothing; zooming and dragging move the picture), Save uploading only the chosen square as a JPEG (checked pixel by pixel on a half-red, half-blue test image), the header changing at once, surviving a reload, and removing. Click-to-enlarge: the big picture opens large in the lightbox (on your own profile, the admin's user details, the Find Candidates best match and a recruiter's view of a candidate), with focus on its close button and back on the picture afterwards; Escape, the backdrop, the picture and ✕ close it, without closing the admin's user details underneath; initials, header pictures, the admin user list's thumbnails and the other candidate cards can't be enlarged. Also the About Me and recruiter information forms (a bad link shows the server's message and saves nothing) and the admin page having no contact fields. |
| `system-settings.test.js` | Admin System Settings: API enforcement of each platform setting (registration, assessment duration and passing score, randomized questions, max attempts, session timeout, recommendations, candidate matching, maintenance mode) and the admin page (saving and resetting, data cleanup, and a signed-in candidate sent to the maintenance page when maintenance mode is turned on). The danger zone's scheduling controls are in `maintenance-schedule.test.js`. |

## Running

1. Use a **local** database containing the test accounts `candidate@test.com`, `recruiter@test.com` and `admin@test.com`, all with password `test1234`. No script creates them; see the API testing section of the main README. The suites refuse to run if `DATABASE_URL` isn't on localhost.
2. Set `EMAIL_DISABLED="true"` in `server/.env`, then start the backend and the frontend, each in its own terminal:
   ```sh
   cd server && npm run dev
   cd client && npm run dev
   ```
3. From `server/`, run every suite (exits with 1 if any check fails):
   ```sh
   npm run test:e2e
   ```
   or one at a time:
   ```sh
   node tests/e2e/personal-settings.test.js
   node tests/e2e/system-settings.test.js
   ```

Each suite restores what it changes (platform settings, the test accounts' preferences, themes, passwords, pictures and contact details) and deletes the data it creates, including uploaded picture files.

When writing a suite: in headless Chrome, real key presses and mouse drags sent through DevTools (`Input.dispatchKeyEvent` / `Input.dispatchMouseEvent`) stop reaching the page after any full page load that follows signing in. Fire them from inside the page instead (`element.dispatchEvent(new KeyboardEvent(...))` or `new MouseEvent(...)`), as `profile-photo-contact.test.js` does for Escape and for dragging in the crop screen, and `maintenance-popup.test.js` does for Escape. A JavaScript `.click()` doesn't move focus the way a real click does, so call `.focus()` first when a check depends on it.

Optional environment variables:

- `E2E_API_URL` (default `http://localhost:5000`) and `E2E_APP_URL` (default `http://localhost:5173`): the backend and frontend under test.
- `CHROME_PATH`: the Chrome executable (default: the standard Windows install path).
- `E2E_OUT_DIR`: where browser profiles and screenshots go (default: a `credify-e2e` folder in the system temp directory).
- `E2E_RESTART_PORT` (default `5057`): the port for the backend that `maintenance-restart.test.js` starts and stops itself. It must be free.
