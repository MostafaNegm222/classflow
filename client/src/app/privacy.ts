import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-privacy',
  imports: [RouterLink],
  template: `
    <section class="auth-card rise-in policy">
      <h2>Privacy policy</h2>
      <p class="sub">ClassFlow is a personal portfolio project, not a company product. Last updated December 1, 2026.</p>

      <h3>What we store</h3>
      <ul>
        <li>Your name, email address and role (instructor or trainee) when you sign up.</li>
        <li>A bcrypt hash of your password. We never store the password itself. Accounts created with Google have no password.</li>
        <li>Content you create in the app: quizzes, attempts, notifications and your instructor profile.</li>
      </ul>

      <h3>Google sign-in</h3>
      <p>
        If you choose "Sign in with Google", we receive your name and email address from Google to create or find your account.
        We do not request access to your Gmail, Drive, contacts or any other Google data.
      </p>

      <h3>Email</h3>
      <p>
        We send only account emails: address verification and password reset. They are delivered through Brevo,
        which processes your email address for that purpose.
      </p>

      <h3>Where data lives</h3>
      <p>The app runs on Vercel and its database is hosted on MongoDB Atlas. Your login session is kept in your browser's local storage.</p>

      <h3>What we do not do</h3>
      <p>We do not sell your data, show ads or use tracking cookies.</p>

      <h3>Deleting your data</h3>
      <p>
        To have your account and its data removed, open an issue at
        <a href="https://github.com/MostafaNegm222/classflow/issues">github.com/MostafaNegm222/classflow</a>
        without posting private details, and we will arrange a private way to confirm it is you.
      </p>

      <p class="swap"><a routerLink="/">Back to the quizzes</a></p>
    </section>
  `,
  styleUrl: './auth.css',
})
export class Privacy {}
