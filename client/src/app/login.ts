import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-card rise-in">
      <h2>Welcome back</h2>
      <p class="sub">Log in to take quizzes and track your progress.</p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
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

      <p class="swap">New to ClassFlow? <a routerLink="/signup">Create an account</a></p>
    </section>
  `,
  styleUrl: './auth.css',
})
export class Login {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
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
        this.error.set(authErrorMessage(err, 'Login failed. Please try again.'));
      },
    });
  }
}
