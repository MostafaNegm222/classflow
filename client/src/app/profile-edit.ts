import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from './api';
import { AuthService, authErrorMessage } from './auth';

@Component({
  selector: 'app-profile-edit',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <section class="auth-card rise-in">
      <h2>Your instructor profile</h2>
      <p class="sub">This is what quiz takers see on your public page.</p>

      @if (!auth.loggedIn()) {
        <p class="sub"><a routerLink="/login">Log in</a> as an instructor to edit your profile.</p>
      } @else if (auth.user()?.role !== 'instructor') {
        <p class="error">Only instructor accounts have a public profile to edit.</p>
      } @else {
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (saved()) {
          <p class="saved" role="status">Profile saved.</p>
        }

        <form [formGroup]="form" (ngSubmit)="submit()">
          <label>
            Headline
            <input type="text" formControlName="headline" placeholder="e.g. Frontend mentor and quiz author" />
          </label>
          <label>
            Bio
            <textarea formControlName="bio" rows="4" placeholder="A few lines about you and what you teach"></textarea>
          </label>
          <label>
            Expertise (comma separated)
            <input type="text" formControlName="expertise" placeholder="HTML, CSS, JavaScript" />
          </label>
          <button type="submit" [disabled]="busy()">
            {{ busy() ? 'Saving...' : 'Save profile' }}
          </button>
        </form>

        @if (profileSlug()) {
          <p class="swap">
            <a [routerLink]="['/instructors', profileSlug()]">View your public profile</a>
          </p>
        }
      }
    </section>
  `,
  styleUrl: './auth.css',
  styles: `
    textarea {
      padding: 0.7rem 0.9rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      resize: vertical;
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease;
    }

    textarea:focus-visible {
      outline: none;
      border-color: var(--accent-2);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.25);
    }

    .saved {
      margin: 0 0 1rem;
      padding: 0.6rem 0.9rem;
      border-radius: 0.6rem;
      color: #34d399;
      background: rgba(52, 211, 153, 0.1);
      border: 1px solid rgba(52, 211, 153, 0.35);
      font-size: 0.9rem;
    }
  `,
})
export class ProfileEdit implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly profileSlug = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    headline: [''],
    bio: [''],
    expertise: [''],
  });

  ngOnInit(): void {
    if (!this.auth.loggedIn() || this.auth.user()?.role !== 'instructor') return;
    this.api.getMyInstructorProfile().subscribe({
      next: (p) => {
        this.profileSlug.set(p.slug);
        this.form.setValue({
          headline: p.headline ?? '',
          bio: p.bio ?? '',
          expertise: (p.expertise ?? []).join(', '),
        });
      },
      error: () => {
        // 404 means no profile yet: the form stays blank and saving creates it.
      },
    });
  }

  protected submit(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    const raw = this.form.getRawValue();
    const expertise = raw.expertise
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
    this.api
      .upsertMyInstructorProfile({ headline: raw.headline, bio: raw.bio, expertise })
      .subscribe({
        next: (p) => {
          this.busy.set(false);
          this.saved.set(true);
          this.profileSlug.set(p.slug);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(authErrorMessage(err, 'Could not save your profile. Please try again.'));
        },
      });
  }
}
