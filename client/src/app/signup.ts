import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';
import { GoogleButton } from './google-button';

@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink, GoogleButton],
  template: `
    <section class="auth-card rise-in">
      @if (sentTo(); as address) {
        <h2>Check your email</h2>
        <p class="ok" role="status">
          We sent a confirmation link to <strong>{{ address }}</strong>. Click it, then log in.
          The link works for 24 hours.
        </p>
        <p class="sub" data-testid="spam-hint">
          Can't find it? Check your spam or junk folder, and mark it as not spam.
        </p>
        <p class="swap"><a routerLink="/login">Go to log in</a></p>
      } @else {
      <h2>Create your account</h2>
      <p class="sub">Join ClassFlow as a trainee, or publish quizzes as an instructor.</p>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <form [formGroup]="form" (ngSubmit)="submit()">
        <label>
          Name
          <input type="text" formControlName="name" autocomplete="name" placeholder="Your full name" />
        </label>
        <label>
          Email
          <input type="email" formControlName="email" autocomplete="email" placeholder="you@example.com" />
        </label>
        <label>
          Password
          <input type="password" formControlName="password" autocomplete="new-password" placeholder="At least 6 characters" />
        </label>

        <fieldset class="role-picker">
          <legend>I am a</legend>
          <label class="role" [class.selected]="form.controls.role.value === 'trainee'">
            <input type="radio" formControlName="role" value="trainee" />
            <span class="role-name">Trainee</span>
            <span class="role-desc">Take quizzes and submit assignments</span>
          </label>
          <label class="role" [class.selected]="form.controls.role.value === 'instructor'">
            <input type="radio" formControlName="role" value="instructor" />
            <span class="role-name">Instructor</span>
            <span class="role-desc">Publish quizzes and grade submissions</span>
          </label>
        </fieldset>

        <button type="submit" [disabled]="form.invalid || busy()">
          {{ busy() ? 'Creating account...' : 'Sign up' }}
        </button>
      </form>
      <app-google-button [role]="form.controls.role.value" />

      <p class="swap">Already have an account? <a routerLink="/login">Log in</a></p>
      }
    </section>
  `,
  styleUrl: './auth.css',
})
export class Signup {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    role: this.fb.nonNullable.control<'trainee' | 'instructor'>('trainee'),
  });

  protected submit(): void {
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.signup(this.form.getRawValue()).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.sentTo.set(res.email);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(authErrorMessage(err, 'Signup failed. Please try again.'));
      },
    });
  }
}
