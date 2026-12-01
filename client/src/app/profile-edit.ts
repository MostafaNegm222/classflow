import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from './api';
import { AuthService, authErrorMessage } from './auth';
import { resizeImageFile } from './avatar';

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

        <div class="avatar-row">
          @if (avatarUrl()) {
            <img class="avatar" [src]="avatarUrl()" alt="Your profile picture" />
          } @else {
            <span class="avatar placeholder" aria-hidden="true">{{ initial() }}</span>
          }
          <div class="avatar-actions">
            <label class="file-btn">
              {{ avatarUrl() ? 'Change picture' : 'Add a profile picture' }}
              <input type="file" accept="image/png,image/jpeg,image/webp" (change)="pickAvatar($event)" />
            </label>
            @if (avatarUrl()) {
              <button type="button" class="link" (click)="removeAvatar()">Remove</button>
            }
            <span class="note">PNG, JPEG or WebP. It is resized to 256 px. Save the profile to keep it.</span>
          </div>
        </div>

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
    .avatar-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.25rem;
    }

    .avatar {
      width: 5rem;
      height: 5rem;
      border-radius: 50%;
      object-fit: cover;
      flex: none;
      border: 2px solid var(--surface-border);
    }

    .avatar.placeholder {
      display: grid;
      place-items: center;
      font-size: 1.8rem;
      font-weight: 800;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .avatar-actions {
      display: grid;
      gap: 0.4rem;
      justify-items: start;
    }

    .file-btn {
      position: relative;
      padding: 0.5rem 1rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: var(--surface);
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
    }

    .file-btn input {
      position: absolute;
      inset: 0;
      opacity: 0;
      cursor: pointer;
      width: 100%;
    }

    .link {
      padding: 0;
      border: none;
      background: none;
      color: #fca5a5;
      font: inherit;
      font-size: 0.85rem;
      cursor: pointer;
    }

    .note {
      font-size: 0.78rem;
      color: var(--muted);
    }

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
  protected readonly avatarUrl = signal('');
  protected readonly initial = () => (this.auth.user()?.name ?? '?').trim().charAt(0).toUpperCase();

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
        this.avatarUrl.set(p.avatarUrl ?? '');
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

  protected pickAvatar(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.error.set(null);
    resizeImageFile(file).then(
      (dataUrl) => this.avatarUrl.set(dataUrl),
      (err: Error) => this.error.set(err.message),
    );
    input.value = '';
  }

  protected removeAvatar(): void {
    this.avatarUrl.set('');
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
      .upsertMyInstructorProfile({ headline: raw.headline, bio: raw.bio, expertise, avatarUrl: this.avatarUrl() })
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
