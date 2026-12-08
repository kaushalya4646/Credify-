# End-to-end suites

Browser tests that drive the real app in headless Chrome and check the database directly.

| Suite | Covers |
| --- | --- |
| `personal-settings.test.js` | The personal Settings page (`/settings`) for candidate, recruiter and admin: the settings API, name and notification preferences, password change confirmed by an emailed code, and Light / Dark / System themes across pages. |
| `system-settings.test.js` | Admin System Settings: API enforcement of each platform setting (registration, assessment duration and passing score, randomized questions, max attempts, session timeout, recommendations, candidate matching, maintenance mode) and the admin page (saving and resetting, scheduled maintenance, data cleanup, the maintenance page for signed-in candidates). |

## Running

1. Use a **local** database with the seeded test accounts (`candidate@test.com`, `recruiter@test.com`, `admin@test.com`, password `test1234`). The suites refuse to run if `DATABASE_URL` isn't on localhost.
2. Start the backend with email off, and the frontend:
   ```sh
   cd server && EMAIL_DISABLED=true npm run dev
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
