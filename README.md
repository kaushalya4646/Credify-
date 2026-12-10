# Credify

Credify is an industry skill-verification and career-readiness platform. Candidates prove their skills by taking assessments. A passing score marks the skill as verified, and each verification can be checked publicly by its credential ID. Candidates choose a target career role and see which required skills they still need to verify. Recruiters search candidates by verified skill and post jobs. Administrators manage the skills, career roles and assessments, along with users and the platform itself.

Credify was built by Group 22 for a software engineering module at the Open University of Sri Lanka (OUSL).

## Tech stack

**Frontend** (`client/`)
- React 19 and React DOM
- React Router 7
- Vite 8 with `@vitejs/plugin-react`
- Tailwind CSS 4 through `@tailwindcss/vite`
- Oxlint for linting

**Backend** (`server/`)
- Node.js with Express 5
- Prisma ORM 6 (`prisma`, `@prisma/client`) on PostgreSQL (`pg`)
- `jsonwebtoken` for JWT authentication and `bcrypt` for password hashing
- Nodemailer (Gmail) for sending emails: password reset links, sign-in and password-change codes, admin invites
- `cors` and `dotenv`, plus `nodemon` in development

**API testing**
- A Postman collection, which can be run with Newman

## Features

### Candidate
- Register, sign in, and reset a forgotten password by email link.
- Build a profile: bio, education, links, years of experience, career interests, self-reported technical skills, projects and certifications, and profile visibility.
- Choose a target career role and see its required skills.
- Take timed assessments (multiple choice, short answer and long answer). Each assessment has an attempt limit, and you can view your results afterwards.
  - Passing an assessment verifies its skill.
  - A later failed attempt never removes a verification.
- View skill gaps: the target role's required skills that aren't verified yet.
- Browse active job postings, apply, and withdraw an application.
- Download your data, or close your account.

### Recruiter
- Find candidates by text, career role or verified skill, and open their profiles.
- Save candidates to a list and mark them as contacted.
- Create job vacancies with required, preferred or optional skills. Save as draft, publish, close, edit or delete them, and view each job's applications.
- Maintain a recruiter and company profile.

### Administrator
- **Dashboard and reports:** reports cover the last 7, 14 or 30 days and can be filtered by user type, career role or skill category.
- **Users:**
  - Edit, suspend, reactivate or delete users, and send a password reset.
  - Invite another admin. The invitee gets a setup email and chooses their own password.
- **Skills:** manage skills and skill categories.
- **Career roles:** manage career roles and the skill level each one requires.
- **Assessments:** create, edit, duplicate and delete them, with a question editor for multiple-choice, short-answer and long-answer questions.
- **System settings:**
  - Registration controls, assessment limits (maximum duration, attempt limit, default passing score, randomized question order) and session timeout.
  - "Clean up expired data": deletes used or expired password reset tokens, two-factor codes and password change codes.
  - A maintenance mode that disables the platform for everyone except admins.
- **Content:** edit the About Us, Privacy Policy and Terms of Service pages, and the Help Center categories and FAQs.
- **Messages:** read feedback, and the submissions from the public site's contact, demo, sales and careers forms.

### All signed-in users
- **In-app notifications:** for example a newly verified skill, a candidate being saved, an application being received, or a job nearing its deadline.
- **Optional two-factor sign-in:** a 6-digit code is emailed at each sign-in.
- **Changing your password:** confirmed with a 6-digit code sent to your email.
- **Personal settings:** theme (light, dark or system) and notification preferences.
- **Feedback:** send it from the Feedback page.

### Public site
- **Landing and information pages:** About Us, Privacy Policy, Terms of Service, Help Center, Talent Search and others.
- **Forms:** contact, request-a-demo, talk-to-sales and careers.
- **Credential check:** the Verify Credentials page confirms a skill verification by its credential ID.

## Prerequisites

- **Node.js:** version 20.19 or newer, or 22.12 or newer. Vite 8 requires this. Development used Node 22.16.
- **npm**
- **PostgreSQL:** a running server and a user that can create databases.
- **A Gmail account with an [app password](https://support.google.com/accounts/answer/185833)** (needs 2-Step Verification turned on) for sending emails. For local development you can skip real sending; see `EMAIL_DISABLED` below.

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/kaushalya4646/Credify-.git
cd Credify-
```

### 2. Install dependencies

```bash
cd server
npm install
cd ../client
npm install
cd ..
```

### 3. Configure environment variables

Copy the examples and fill them in:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Never commit a `.env` file. Both are in `.gitignore`.

**`server/.env`**

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string, e.g. `postgresql://postgres:<password>@localhost:5432/credify` |
| `JWT_SECRET` | Yes | Secret used to sign login tokens. Use a long random value. |
| `EMAIL_USER` | Yes, unless emails are disabled | The Gmail address that sends emails |
| `EMAIL_APP_PASSWORD` | Yes, unless emails are disabled | A Gmail app password for that account (not the normal password) |
| `CLIENT_URL` | Yes | Where the frontend runs (`http://localhost:5173`); used to build links in emails |
| `EMAIL_DISABLED` | No | Set to `"true"` in development or testing to log emails to the console instead of sending them |
| `PORT` | No | Port for the API (default `5000`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Only for step 5 | Used once by `npm run create-admin`; remove them afterwards |

**`client/.env`**

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Base URL of the API, e.g. `http://localhost:5000` |

### 4. Create the database schema

```bash
cd server
npx prisma migrate dev
```

This applies all migrations in `server/prisma/migrations` and generates the Prisma Client. If the database named in `DATABASE_URL` doesn't exist yet, Prisma creates it.

Optionally, fill the public About Us, Privacy Policy, Terms of Service and Help Center pages with their starting text. This is safe to re-run, and it never overwrites an admin's edits:

```bash
npm run seed:content
```

### 5. Create the first admin account (one time)

Admin accounts can't be created through public registration. To create the first one, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 8 characters) in `server/.env`, then run:

```bash
npm run create-admin
```

If an admin account already exists, the script does nothing. Afterwards, remove `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`. Further admins can be invited from the admin Users page.

A new database has no skills, career roles or assessments. Sign in as the admin and create them, so candidates have something to take. Candidates and recruiters register through the Register page.

### 6. Start the development servers

In two terminals:

```bash
# Terminal 1: API on http://localhost:5000
cd server
npm run dev
```

```bash
# Terminal 2: web app on http://localhost:5173
cd client
npm run dev
```

You can check the API with `GET http://localhost:5000/api/health`, which returns `{"status":"ok"}`.

### Other scripts

| Where | Script | What it does |
| --- | --- | --- |
| `server` | `npm run dev` | Starts the API with nodemon (restarts on changes) |
| `server` | `npm start` | Starts the API with Node |
| `server` | `npm run seed:content` | Seeds the public content pages and Help Center |
| `server` | `npm run create-admin` | Creates the first admin account |
| `server` | `npm run test:e2e` | Runs the end-to-end browser suites (see [End-to-end tests](#end-to-end-tests)) |
| `client` | `npm run dev` | Starts the Vite dev server |
| `client` | `npm run build` | Builds the frontend into `client/dist` |
| `client` | `npm run preview` | Serves the built frontend locally |
| `client` | `npm run lint` | Runs Oxlint |

## API testing (Postman / Newman)

The API is covered by a Postman collection, `server/credify.postman_collection.json` ("Credify API"). It has 117 requests grouped by area: auth, skills, career roles, assessments, jobs, admin and so on. Each request has a description of what it does and the responses to expect.

Note that this is a collection for exercising the API, not an automated test suite. It has no pass/fail assertions. Its only scripts are on the three "Login" requests, which save the returned token into the `adminToken`, `candidateToken` and `recruiterToken` collection variables. The server's `npm test` script is the default placeholder and runs no tests; the automated tests are the [end-to-end suites](#end-to-end-tests).

**Using it in Postman**
1. Import the collection. `baseUrl` defaults to `http://localhost:5000`.
2. With the API running, send "Login Admin", "Login Candidate" and "Login Recruiter" first. The login request bodies use `admin@test.com`, `candidate@test.com` and `recruiter@test.com` with password `test1234`. These accounts aren't created by any script: register the candidate and recruiter yourself, create the admin with `npm run create-admin`, or edit the bodies to match your own accounts.
3. Before sending a request that contains a placeholder (`REPLACE_SKILL_ID`, `REPLACE_JOB_ID`, `REPLACE_RESET_TOKEN` and so on), replace it with a real ID or token.

**Running it with Newman** (no install needed with `npx`):

```bash
cd server
npx newman run credify.postman_collection.json
```

This sends every request in order and prints each response status. Because placeholders aren't filled in automatically, those requests return 4xx errors.

> **Warning:** the collection includes requests that really change or delete data, such as Delete User, Close My Account, Reset Password, Confirm Password Change and Clean Up Expired Data. Some requests also send real emails. Run it only against a development database, and set `EMAIL_DISABLED="true"` if you don't want emails sent.

## End-to-end tests

`server/tests/e2e/` holds automated browser tests. They drive the real app in headless Chrome, check the results in the database, and report pass or fail for each check.

| Suite | Covers |
| --- | --- |
| `admin-my-settings.test.js` | The admin My Settings page: reachable from every admin page, Light / Dark / System apply and persist across reloads and sign-ins, each admin's setting is their own, System Settings is unaffected, and the page reads well in dark mode |
| `maintenance-page.test.js` | The maintenance page and its optional "estimated back online" time: setting and validating the estimate, signed-in users sent to the page when maintenance starts, the live countdown, "back online shortly" once it passes, anonymous visitors, and "back online" when it's turned off. Takes about 3 minutes because it waits for real countdowns |
| `maintenance-popup.test.js` | The warning before scheduled maintenance: the red countdown banner and the popup. It appears for candidates and recruiters but not admins, can be closed with ×, "OK, got it" or Escape, stays closed across reloads and pages, shows again for a new schedule or in a new tab, and doesn't stop the sign-out when maintenance starts |
| `maintenance-restart.test.js` | Scheduled maintenance across backend restarts: a server restarted mid-countdown still starts maintenance on time, and one that was down when the time passed starts it as soon as it's back. Starts its own backend on port 5057 so it can restart it |
| `maintenance-schedule.test.js` | Scheduled maintenance: the 10 seconds to 12 hours limits, admin-only scheduling and cancelling, the automatic start locking people out exactly like turning maintenance on by hand, and in the browser the admin's countdown and the candidate's and recruiter's banners until they're sent to the maintenance page |
| `maintenance-tabs.test.js` | Two tabs of one signed-in candidate: both go to the maintenance page when it starts; outside maintenance, signing out in one tab still sends the other to the login page |
| `personal-settings.test.js` | The personal Settings page for candidates, recruiters and admins: name and notification preferences, password change confirmed by an emailed code, and Light / Dark / System themes |
| `profile-photo-contact.test.js` | Profile pictures and contact details: cropping a picture to a square before it's uploaded (zoom, drag, cancel, and only the chosen square uploaded), replacing and removing it (JPG, PNG or WebP up to 2 MB, checked by the server), the picture showing in the header at once and on other people's lists, clicking a big picture to see it large (and small ones not), phone and LinkedIn/GitHub links for candidates and recruiters with their link rules, and admins having none |
| `system-settings.test.js` | Admin System Settings: how each platform setting is enforced by the API, and the page itself (saving, data cleanup, the maintenance page) |

**Running them**
1. Use a local development database containing the accounts `candidate@test.com`, `recruiter@test.com` and `admin@test.com`, all with password `test1234` (see the Postman section above for how to create them).
2. Have Google Chrome installed. If it isn't at the standard Windows path, set `CHROME_PATH`.
3. Set `EMAIL_DISABLED="true"` in `server/.env`, then start the API and the web app:
   ```bash
   # Terminal 1
   cd server
   npm run dev
   ```
   ```bash
   # Terminal 2
   cd client
   npm run dev
   ```
4. In a third terminal:
   ```bash
   cd server
   npm run test:e2e
   ```

This runs every suite in turn, prints a summary, and exits with code 1 if any check failed. To run one suite on its own, use `node tests/e2e/<suite>.test.js` from `server/`. [`server/tests/e2e/README.md`](server/tests/e2e/README.md) lists the optional settings, such as other ports.

> **Warning:** the suites change real data while they run (platform settings, and the test accounts' preferences and passwords), then put it back and delete anything they created. They refuse to run if `DATABASE_URL` doesn't point at a database on localhost.

## Folder structure

```
Credify-/
├── client/                         React frontend (Vite)
│   ├── public/                     Static files (favicon, icons)
│   ├── src/
│   │   ├── api/client.js           fetch wrapper for the API (auth header, error handling)
│   │   ├── assets/                 Images
│   │   ├── components/             Shared components (navbar, footer, menus, password-change flow, ...)
│   │   ├── content/                Static site content
│   │   ├── context/AuthContext.jsx Signed-in user state
│   │   ├── pages/                  One file per page (candidate, recruiter, admin and public pages)
│   │   ├── utils/                  Helpers (skill gaps, content pages, row menus, ...)
│   │   ├── App.jsx                 Routes
│   │   ├── main.jsx                Entry point
│   │   └── index.css               Tailwind and global styles
│   ├── .env.example
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/                         Express API
│   ├── prisma/
│   │   ├── schema.prisma           Data model
│   │   ├── migrations/             Migration history
│   │   ├── create-admin.js         One-time admin bootstrap (npm run create-admin)
│   │   └── seed-content.js         Content page seed (npm run seed:content)
│   ├── src/
│   │   ├── controllers/            Request handlers, one per area
│   │   ├── routes/                 Express routers mounted under /api/...
│   │   ├── middleware/             authMiddleware.js (JWT check, role check)
│   │   ├── lib/                    Prisma client, mailer, notifications, platform settings
│   │   ├── app.js                  Express app and route mounting
│   │   └── server.js               Starts the HTTP server
│   ├── tests/e2e/                  End-to-end browser suites (npm run test:e2e)
│   ├── credify.postman_collection.json
│   ├── prisma7.config.ts           Prisma 7-style config file (not used by the Prisma 6 CLI this project runs)
│   ├── .env.example
│   └── package.json
└── CLAUDE.md
```

### Data model

These are the main models in `server/prisma/schema.prisma`:

- **Users and profiles:**
  - `User`, with role `CANDIDATE`, `RECRUITER` or `ADMIN`.
  - `CandidateProfile`, with its `Project` and `Certification` records.
  - `RecruiterProfile`.
- **Skills and roles:** `Skill` and `CareerRole`, linked by `CareerRoleSkill` (the level each role requires).
- **Assessments:** `Assessment`, `AssessmentQuestion`, `AssessmentAttempt` and `AttemptAnswer`.
- **Verification:** `SkillVerification`, one record per user and skill.
- **Jobs:** `Job`, `JobSkill` and `Application`.
- **Recruiter lists:** `SavedCandidate`.
- **Platform settings:** `Settings`, a single row.
- **Sign-in and account security:** `PasswordResetToken`, `TwoFactorCode` and `PasswordChangeCode`. Only hashes of the tokens and codes are stored.
- **Messages and notifications:** `Notification`, `Feedback` and `MarketingSubmission`.
- **Site content:** `ContentPage` with its `ContentSection` records, and `HelpCategory` with its `HelpFaq` records.

## Contributors

Group 22:

- A. P. K. Dissanayake (Team Leader)
- J. A. K. H. S. Appuhami
- W. S. D. Wijedasa
- H. R. H. S. Rathnayake
