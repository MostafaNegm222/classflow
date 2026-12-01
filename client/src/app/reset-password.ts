import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';

@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-card rise-in">
      <h2>Choose a new password</h2>

      @if (done()) {
        <p class="ok" role="status">Password updated. You were signed out everywhere.</p>
        <p class="swap"><a routerLink="/login">Log in with your new password</a></p>
      } @else if (!token || !uid) {
        <p class="error">This reset link is missing its token. Request a new one.</p>
        <p class="swap"><a routerLink="/forgot-password">Request a new link</a></p>
      } @else {
        <p class="sub">Every device that is logged in will need to log in again.</p>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <form [formGroup]="form" (ngSubmit)="submit()">
          <label>
            New password
            <input type="password" formControlName="password" autocomplete="new-password" placeholder="At least 6 characters" />
          </label>
          <label>
            Confirm password
            <input type="password" formControlName="confirm" autocomplete="new-password" placeholder="Repeat the password" />
          </label>
          @if (mismatch()) {
            <p class="error">Passwords do not match.</p>
          }
          <button type="submit" [disabled]="form.invalid || mismatch() || busy()">
            {{ busy() ? 'Saving...' : 'Reset password' }}
          </button>
        </form>
      }
    </section>
  `,
  styleUrl: './auth.css',
})
export class ResetPassword {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly token = this.query.get('token') ?? '';
  protected readonly uid = this.query.get('uid') ?? '';

  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirm: ['', [Validators.required]],
  });

  protected mismatch(): boolean {
    const v = this.form.getRawValue();
    return v.confirm.length > 0 && v.password !== v.confirm;
  }

  protected submit(): void {
    if (this.form.invalid || this.mismatch() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.resetPassword(this.uid, this.token, this.form.getRawValue().password).subscribe({
      next: () => {
        // The server bumped the session version: drop any local session too.
        this.auth.logout();
        this.busy.set(false);
        this.done.set(true);
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(authErrorMessage(err, 'Could not reset the password. Request a new link.'));
      },
    });
  }
}
