import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-card rise-in">
      <h2>Forgot your password?</h2>
      <p class="sub">Enter your email and we will send you a reset link, valid for 15 minutes.</p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (sent()) {
        <p class="ok" role="status">
          If that email has an account, a reset link is on its way. Check your inbox.
        </p>
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()">
          <label>
            Email
            <input type="email" formControlName="email" autocomplete="email" placeholder="you@example.com" />
          </label>
          <button type="submit" [disabled]="form.invalid || busy()">
            {{ busy() ? 'Sending...' : 'Send reset link' }}
          </button>
        </form>
      }

      <p class="swap"><a routerLink="/login">Back to log in</a></p>
    </section>
  `,
  styleUrl: './auth.css',
})
export class ForgotPassword {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: () => {
        this.busy.set(false);
        this.sent.set(true);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(authErrorMessage(err, 'Could not send the reset email. Please try again.'));
      },
    });
  }
}
