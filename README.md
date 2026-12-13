# ClassFlow

[![CI](https://github.com/MostafaNegm222/classflow/actions/workflows/ci.yml/badge.svg)](https://github.com/MostafaNegm222/classflow/actions/workflows/ci.yml)

## 1. Description

A lightweight classroom platform for instructors and trainees, built to put class content, quizzes and progress tracking in one place. Instructors manage quizzes with automatic grading; trainees take published quizzes and get their score instantly.

**Status:** Working end to end and deployed. Everything listed in section 6 runs on the deployed client against the deployed API, and both test suites pass. The short list under "Not built yet" is deliberate scope, not breakage. The API, Docker setup, quizzes, assignments and email-verified accounts work. The Angular frontend (`client/`) has the quiz catalog, signup, login, password reset, quiz creation and taking, instructor profiles, notifications, an admin page, the trainee progress screen, an assignments page where trainees submit their work and see their grade, a grading screen for instructors, and a form for creating assignments.

**Try it:** the deployed site has a demo trainee account, `mostafanegmnti+classflow@gmail.com` / `Demo12345!`. It can take the published sample quizzes, submit the sample assignment and see its own progress. Instructor screens (creating quizzes, grading) and the admin page need accounts with those roles; an admin is made by hand (section 6).

## 2. Technologies and Versions

- **Backend (`server/`)**: Node.js with Express ^4.19.2, MongoDB with Mongoose ^8.5.1, JWT ^9.0.2 (auth), bcryptjs ^2.4.3, google-auth-library ^9.11.0 (Google sign-in), Nodemailer ^6.9.14 (password-reset emails), dotenv ^16.4.5, cors ^2.8.5
- **DevOps**: Docker and docker compose for the API + MongoDB
- **Tests**: Jest ^30.5.2, nodemon ^3.1.4 (dev)
- **Frontend (`client/`)**: Angular 22 (standalone components, signals, TypeScript), with a spec file next to each component, run by Vitest through `ng test`

## 3. Requirements and Dependencies

- Docker (for the easiest run), or Node.js 20+ and MongoDB for a local run
- Server dependencies are installed with `npm install` inside `server/` (see `server/package.json`)

## 4. Installation and Run Steps

**With Docker (easiest)**

```bash
git clone https://github.com/MostafaNegm222/classflow.git
cd classflow
docker compose up --build
```

- API health check: http://localhost:5000/api/health
- Stop: Ctrl+C, then `docker compose down` (add `-v` to also delete the database data)

**Locally (without Docker)**

```bash
cd server
npm install
cp .env.example .env   # then fill in the values (see section 5)
npm run dev
```

**Client**

```bash
cd client
npm install
npm start   # http://localhost:4200, pointing at the local API
```

## 5. Environment Variables

Server `.env` (listed in `server/.env.example` with example values; no secrets are stored in the repo):

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (5000) |
| `MONGO_URI` | MongoDB connection string (`mongodb://mongo:27017/classflow` inside compose) |
| `DB_NAME` | Optional: pin the database inside the cluster the URI points to (production uses `classflow_prod`) |
| `JWT_SECRET` | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. 7d) |
| `GOOGLE_CLIENT_ID` | Google sign-in (OAuth 2.0 Web Client ID) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Password-reset emails |
| `CLIENT_URL` | Where password-reset links point (the client app) |

## 6. Usage and Main Features

- **Auth**: email/password signup and login, Google sign-in, forgot/reset password by email, JWT-based sessions with instructor and trainee roles.
- **Admin page** (`/admin`, admin accounts only): list students and instructors separately, verify an email by hand, move an account between trainee and instructor, edit a profile, email the owner a password reset link (admins never see or set passwords), delete an account (with a confirm step), and manage any quiz: edit title, description and published state, add, edit or remove questions, delete the quiz. Every `/api/admin` route checks the admin role on the server. Admin accounts are created by hand (`server/scripts/bootstrapAdmin.js` or by changing `role` in the database); nobody can pick `admin` at signup.
- **Instructor profiles**: list and search instructors, and view each instructor's public profile.
- **Quizzes**: instructors create, publish, edit and delete quizzes with objective questions; visitors see published quizzes without the answers; logged-in users submit their answers and get automatic grading with their score.
- **Progress**: a logged-in trainee gets their progress in one call (`GET /api/quizzes/my/progress`): per quiz, the number of attempts, best score, latest score and the date of the last attempt, plus the totals and the average of their best scores. Quizzes that were deleted after an attempt still appear, marked as a deleted quiz. The `/progress` screen shows the totals and the same per-quiz table, and keeps deleted quizzes in the list without a link.
- **Assignments**: instructors create assignments at `/assignments/new` (title, brief, due date, publish now) and can still edit or delete them through the API; `/assignments` in the client lists the published ones and lets a logged-in trainee submit text and a link, update that submission, and see the grade and feedback once the instructor who owns the assignment grades it (`PUT /api/assignments/submissions/:id/grade`, a 0-100 grade plus optional feedback). `/grading` is the instructor side: it lists your own assignments with how many submissions each has, shows each submission, and saves a grade with optional feedback.
- **Roles**: a trainee takes published quizzes, submits assignments and sees their own progress; an instructor also creates quizzes and assignments, and grades submissions; an admin also gets the admin page. The role is chosen when an account is created, and an admin can move an account between trainee and instructor from the admin page.

Server code follows a layered structure: routes -> controllers -> services -> Mongoose models, with a shared API features helper (filter/search/sort/pagination) and central error handling.

**Not built yet:** editing and deleting assignments in the client (the API supports both), a notification when work is graded, and paging in the admin lists (they show every account). Promoting a student to instructor does not create an instructor profile for them; they fill it in from the Profile screen.

## 7. Demo and Deployment

The API is deployed on Vercel: https://classflow-peach.vercel.app (health check: `/api/health`). It uses a MongoDB Atlas cluster with a dedicated database (`classflow_prod`) and an Atlas user limited to that database. The Angular client is deployed on Vercel too: https://classflow-app-woad.vercel.app (it talks to that API); you can also run it locally against a local API.

Lighthouse on the deployed client (December 2026, desktop): performance 99, accessibility 100, best practices 100, SEO 100.

The live site carries the sample quizzes from `server/scripts/seedDemo.js` plus one sample assignment, "Sample Assignment: Build a quiz question", with a single graded sample submission. That is demo data, not real student work; it is there so the trainee and grading screens have something to show.

## 8. Running Tests

```bash
cd server
npm test
```

Jest suites cover the auth, quiz, assignment and admin flows (see `server/tests/`).

```bash
cd client
npm test
```

Vitest runs the component specs next to the code, one per screen, including the auth flows, the quiz builder, the grading screen and the admin page.

## 9. How it is built

**Layers.** A request goes route -> controller -> service -> model. Controllers only translate HTTP to a service call and back; the rules live in `server/src/services/`, one file per area (auth, quiz, assignment, instructor, follow, admin). That is why the tests can cover the flows without a database: the service boundary is the seam.

**Data model.** Five collections in MongoDB through Mongoose:

- `User`: name, email, hashed password, `role` (`trainee`, `instructor` or `admin`), `emailVerified`, `tokenVersion`, plus the hashed reset and verification tokens. The token fields are `select: false` so they never leave the API by accident.
- `Instructor`: the public profile for an account with the instructor role: headline, bio, expertise tags, avatar. A promoted account has no profile until it fills one in, which is why the grading screen now says so instead of failing.
- `Quiz`: title, slug, description, `published`, and questions with options and a correct index. The public list never includes the answers.
- `Assignment`: title, brief, due date, `published`, and the instructor who owns it.
- `Submission`: one per trainee per assignment, with the work text, an optional link, the grade and the feedback. A quiz attempt is its own record with the answers and the score.

**Auth flow.** Signup hashes the password with bcryptjs and stores a hashed one-time token with a 24-hour life; the plain token only travels in the emailed link. Confirming it sets `emailVerified`, and login refuses an unconfirmed account with a specific code the client turns into "resend the link". Login answers with a JWT carrying the account id, the role and `tv` (the token version). `protect` re-reads the account on every request and rejects a token whose `tv` no longer matches, so a password reset or a deleted account takes effect immediately instead of when the token expires. `requireRole(...)` then gates the instructor and admin routes. A password reset also sets `emailVerified`, because following the link proves the person reads that inbox.

**Two rules worth knowing.** The client never decides permissions on its own: every screen is backed by a server check, and the nav only mirrors what the API will allow. And the sample data (`server/scripts/seedDemo.js`) is clearly labelled, so a visitor can tell demo content from real work.
