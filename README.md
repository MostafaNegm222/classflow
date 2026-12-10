# ClassFlow

## 1. Description

A lightweight classroom platform for instructors and trainees, built to put class content, quizzes and progress tracking in one place. Instructors manage quizzes with automatic grading; trainees take published quizzes and get their score instantly.

**Status:** In active development. The API, Docker setup, quizzes, assignments and email-verified accounts work. The Angular frontend (`client/`) has the quiz catalog, signup, login, password reset, quiz creation and taking, instructor profiles, notifications, an admin page, the trainee progress screen, an assignments page where trainees submit their work and see their grade, a grading screen for instructors, and a form for creating assignments.

## 2. Technologies and Versions

- **Backend (`server/`)**: Node.js with Express ^4.19.2, MongoDB with Mongoose ^8.5.1, JWT ^9.0.2 (auth), bcryptjs ^2.4.3, google-auth-library ^9.11.0 (Google sign-in), Nodemailer ^6.9.14 (password-reset emails), dotenv ^16.4.5, cors ^2.8.5
- **DevOps**: Docker and docker compose for the API + MongoDB
- **Tests**: Jest ^30.5.2, nodemon ^3.1.4 (dev)
- **Frontend (`client/`)**: Angular (standalone components, TypeScript), with a Jasmine/Karma spec file next to each component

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
- Server code follows a layered structure: routes -> controllers -> services -> Mongoose models, with a shared API features helper (filter/search/sort/pagination) and central error handling.

Still planned: editing and deleting assignments in the client, and a notification when work is graded.

## 7. Screenshots / Demo

The API is deployed on Vercel: https://classflow-peach.vercel.app (health check: `/api/health`). It uses a MongoDB Atlas cluster with a dedicated database (`classflow_prod`) and an Atlas user limited to that database. The Angular client is deployed on Vercel too: https://classflow-app-woad.vercel.app (it talks to that API); you can also run it locally against a local API.

## 8. Running Tests

```bash
cd server
npm test
```

Jest suites cover the auth and quiz flows (see `server/tests/`).
