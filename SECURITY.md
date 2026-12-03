# Security notes

ClassFlow is a portfolio project. This file lists what is protected, what is not, and how to report a problem.

## What is in place
- Passwords are hashed with bcrypt. Email-verification and password-reset tokens are random, stored only as bcrypt hashes, and expire (24 hours and 15 minutes).
- Login is refused until the email is verified (switchable with `REQUIRE_EMAIL_VERIFICATION=false` for a rollout; the default is on).
- JWTs are signed with HS256 and verified with the algorithm pinned. A password reset invalidates older sessions.
- Admin routes need a logged-in account with the `admin` role. Nobody can pick `admin` at signup.
- Admin actions (verify, edit profile, delete user, manage any quiz) go through `/api/admin`, which checks the role on the server for every route. Admins cannot delete admin accounts or change roles, and they never see or set passwords: a password reset is an email to the account owner. The `/admin` page in the client is only a convenience; hiding it does not protect anything, the API does.
- Request input is stripped of Mongo operator keys (`$ne`, `$where`) and emails and passwords must be plain strings.
- List endpoints accept only allow-listed filters, escape the search text, reject `+field` selections and cap page size at 100.
- Unexpected server errors return a generic message; details go to the server log only.
- CORS accepts only the origin in `CLIENT_URL` (plus localhost when it is unset).
- Auth endpoints have a per-instance rate limit (60 requests per 15 minutes per IP).
- Secrets live only in environment variables (Vercel). `.env` files are git-ignored; `server/.env.example` has names and placeholders only.

## Known limits
- The rate limit is in memory, so on serverless hosting each warm instance counts separately. It slows brute force down but is not a global limit.
- The login token is kept in the browser's local storage, so an XSS bug would expose it. The app renders user text through Angular's default escaping and has no raw-HTML sinks.
- No Content-Security-Policy header yet.
- Passwords need at least 6 characters.

## Reporting
Open an issue on this repository without posting private details, or message the owner on GitHub.
