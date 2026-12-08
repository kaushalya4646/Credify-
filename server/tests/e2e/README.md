# End-to-end suites

Browser tests that drive the real app in headless Chrome and check the database directly.

| Suite | Covers |
| --- | --- |
| `admin-my-settings.test.js` | The admin My Settings page (`/admin/my-settings`): the link in every admin page's sidebar and the profile menu, Light / Dark / System applying at once and persisting across reloads, sign-ins and the first paint, the setting being per admin account (checked with a temporary second admin, deleted afterwards), the notification switches, System Settings staying platform-only, and a dark-mode contrast scan of the page. |
| `maintenance-page.test.js` | The maintenance page (`/maintenance`) and its optional "estimated back online" time: the estimate API (validation, admin-only, scheduled vs on), the admin controls on System Settings, signed-in candidates and recruiters sent to the page when maintenance starts, the live countdown, "We'll be back online shortly" once it passes, clearing it, sign-in attempts and anonymous visitors during maintenance, and the page switching to "back online" when it's turned off. Takes about 3 minutes (it waits for real countdowns). |
| `maintenance-popup.test.js` | The warning shown before scheduled maintenance: the red countdown banner and the dismissible popup. When it appears (candidates and recruiters, not admins), its message, accessibility (alert dialog, labelled and focused close button) and live countdown, the red styling, closing it with ×, "OK, got it" and Escape, staying closed across reloads, pages and polls (remembered per tab, per scheduled start time), showing again for a new schedule and in a new tab, and an open popup not stopping the sign-out when maintenance starts. Takes about 2 minutes. |
| `maintenance-tabs.test.js` | Two tabs of one signed-in candidate (a shared session): both end up on `/maintenance` with the estimate when it starts; outside maintenance, signing out in one tab still sends the other to the login page with "signed out in another tab". |
| `personal-settings.test.js` | The personal Settings page (`/settings`) for candidate, recruiter and admin: the settings API, name and notification preferences, password change confirmed by an emailed code, and Light / Dark / System themes across pages. |
| `system-settings.test.js` | Admin System Settings: API enforcement of each platform setting (registration, assessment duration and passing score, randomized questions, max attempts, session timeout, recommendations, candidate matching, maintenance mode) and the admin page (saving and resetting, scheduled maintenance, data cleanup, the maintenance page for signed-in candidates). |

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

Each suite restores what it changes (platform settings, the test accounts' preferences, themes and passwords) and deletes the data it creates.

Optional environment variables:

- `E2E_API_URL` (default `http://localhost:5000`) and `E2E_APP_URL` (default `http://localhost:5173`): the backend and frontend under test.
- `CHROME_PATH`: the Chrome executable (default: the standard Windows install path).
- `E2E_OUT_DIR`: where browser profiles and screenshots go (default: a `credify-e2e` folder in the system temp directory).
