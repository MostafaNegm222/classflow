import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorCode, authErrorMessage } from './auth';
import { GoogleButton } from './google-button';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, GoogleButton],
  template: `
    <section class="auth-card rise-in">
      <h2>Welcome back</h2>
      <p class="sub">Log in to take quizzes and track your progress.</p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (needsVerification()) {
        <p class="sub">
          <button type="button" class="resend" [disabled]="resent()" (click)="resend()">
            {{ resent() ? 'Link sent, check your inbox' : 'Send me a new link' }}
          </button>
        </p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()">
        <label>
          Email
          <input type="email" formControlName="email" autocomplete="email" placeholder="you@example.com" />
        </label>
        <label>
          Password
          <input type="password" formControlName="password" autocomplete="current-password" placeholder="Your password" />
        </label>
        <a class="forgot" routerLink="/forgot-password">Forgot your password?</a>
        <button type="submit" [disabled]="form.invalid || busy()">
          {{ busy() ? 'Logging in...' : 'Log in' }}
        </button>
      </form>
      <app-google-button />

      <p class="swap">New to ClassFlow? <a routerLink="/signup">Create an account</a></p>
    </section>
  `,
  styleUrl: './auth.css',
  styles: `
    .resend {
      padding: 0;
      border: none;
      background: none;
      color: var(--accent-2);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
      width: auto;
    }
  `,
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly needsVerification = signal(false);
  protected readonly resent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (err) => {
        this.busy.set(false);
        this.needsVerification.set(authErrorCode(err) === 'EMAIL_NOT_VERIFIED');
        this.error.set(authErrorMessage(err, 'Login failed. Please try again.'));
      },
    });
  }

  protected resend(): void {
    this.auth.resendLink(this.form.getRawValue().email).subscribe({ next: () => this.resent.set(true) });
  }
}
