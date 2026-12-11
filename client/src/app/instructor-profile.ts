import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, InstructorProfile, Quiz } from './api';
import { AuthService } from './auth';

@Component({
  selector: 'app-instructor-profile',
  imports: [RouterLink],
  template: `
    <p class="back rise-in"><a routerLink="/">&larr; All quizzes</a></p>
    @if (loading()) {
      <p class="state">Loading profile...</p>
    } @else if (profile(); as p) {
      <header class="head rise-in">
        <div class="id-row">
          @if (p.avatarUrl) {
            <img class="avatar" [src]="p.avatarUrl" [alt]="'Photo of ' + (p.user?.name || 'the instructor')" />
          } @else {
            <span class="avatar placeholder" aria-hidden="true">{{ (p.user?.name || 'I').charAt(0).toUpperCase() }}</span>
          }
          <div>
            <h2>{{ p.user?.name || 'Instructor' }}</h2>
            @if (canFollow()) {
              <div class="follow-row">
                <button type="button" class="follow-btn" [class.on]="following()" [disabled]="followBusy()" (click)="toggleFollow()">
                  {{ following() ? 'Following' : 'Follow' }}
                </button>
                <span class="followers">{{ followers() }} {{ followers() === 1 ? 'follower' : 'followers' }}</span>
              </div>
              @if (following()) {
                <p class="follow-note">You will be notified when this instructor publishes a new quiz.</p>
              }
            } @else if (!auth.loggedIn()) {
              <p class="follow-note"><a routerLink="/login">Log in</a> to follow and get notified about new quizzes.</p>
            }
            @if (followError()) {
              <p class="follow-note err" role="alert">{{ followError() }}</p>
            }
          </div>
        </div>
        @if (p.headline) {
          <p class="headline">{{ p.headline }}</p>
        }
        @if (p.bio) {
          <p class="bio">{{ p.bio }}</p>
        }
        @if (p.expertise.length) {
          <ul class="chips">
            @for (tag of p.expertise; track tag) {
              <li>{{ tag }}</li>
            }
          </ul>
        }
      </header>

      <h3 class="section-title rise-in">Published quizzes</h3>
      @if (quizzes().length === 0) {
        <p class="state">No published quizzes yet.</p>
      } @else {
        <ul class="quiz-grid">
          @for (quiz of quizzes(); track quiz._id) {
            <li class="card rise-in" [style.animation-delay]="$index * 90 + 'ms'">
              <a [routerLink]="['/quizzes', quiz.slug]">{{ quiz.title }}</a>
              @if (quiz.description) {
                <p>{{ quiz.description }}</p>
              }
              <span class="meta">{{ quiz.questions.length }} questions</span>
            </li>
          }
        </ul>
      }
    } @else {
      <p class="state error">Instructor not found.</p>
    }
  `,
  styles: `
    .id-row {
      display: flex;
      align-items: center;
      gap: 1.1rem;
      flex-wrap: wrap;
      /* Room between the name/Follow block and the headline under it. */
      margin-bottom: 1.1rem;
    }

    .avatar {
      width: 5.5rem;
      height: 5.5rem;
      border-radius: 50%;
      object-fit: cover;
      flex: none;
      border: 2px solid var(--surface-border);
    }

    .avatar.placeholder {
      display: grid;
      place-items: center;
      font-size: 2rem;
      font-weight: 800;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .follow-row {
      display: flex;
      align-items: center;
      gap: 0.8rem;
      margin-top: 0.55rem;
    }

    .follow-btn {
      padding: 0.45rem 1.2rem;
      border-radius: 999px;
      border: none;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .follow-btn.on {
      color: var(--text);
      background: var(--surface);
      border: 1px solid var(--surface-border);
    }

    .follow-btn:disabled {
      opacity: 0.6;
    }

    .followers,
    .follow-note {
      color: var(--muted);
      font-size: 0.85rem;
    }

    .follow-note {
      margin: 0.4rem 0 0;
    }

    .follow-note a {
      color: var(--accent-2);
    }

    .follow-note.err {
      color: #fca5a5;
    }

    .back a {
      text-decoration: none;
      color: var(--muted);
      font-size: 0.9rem;
    }

    .back a:hover {
      color: var(--accent-2);
    }

    .head {
      margin: 1rem 0 2rem;
      padding: 1.5rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
      backdrop-filter: blur(12px);
    }

    .head h2 {
      margin: 0 0 0.4rem;
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }

    .headline {
      margin: 0;
      line-height: 1.45;
      color: var(--accent-2);
      font-weight: 600;
    }

    .bio {
      margin: 0.7rem 0 0;
      color: var(--muted);
    }

    .chips {
      list-style: none;
      margin: 1.15rem 0 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .chips li {
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--accent-3);
      border: 1px solid rgba(244, 114, 182, 0.4);
      background: rgba(244, 114, 182, 0.08);
    }

    .section-title {
      margin: 0 0 1rem;
      font-size: 1.1rem;
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .state {
      color: var(--muted);
    }

    .error {
      color: #fca5a5;
    }

    .quiz-grid {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 1rem;
    }

    .card {
      position: relative;
      padding: 1.25rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
      backdrop-filter: blur(12px);
      transition:
        transform 0.25s ease,
        border-color 0.25s ease,
        box-shadow 0.25s ease;
    }

    .card:hover {
      transform: translateY(-4px);
      border-color: rgba(34, 211, 238, 0.5);
      box-shadow: 0 12px 32px rgba(11, 16, 35, 0.6);
    }

    .card a {
      font-weight: 700;
      font-size: 1.05rem;
      text-decoration: none;
      color: var(--text);
    }

    .card a::after {
      content: '';
      position: absolute;
      inset: 0;
    }

    .card a:hover {
      color: var(--accent-2);
    }

    .card p {
      margin: 0.5rem 0 0;
      color: var(--muted);
      font-size: 0.9rem;
    }

    .meta {
      display: inline-block;
      margin-top: 0.9rem;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      font-size: 0.72rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--accent-2);
      border: 1px solid rgba(34, 211, 238, 0.35);
    }
  `,
})
export class InstructorProfilePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly profile = signal<InstructorProfile | null>(null);
  protected readonly quizzes = signal<Quiz[]>([]);
  protected readonly loading = signal(true);
  protected readonly following = signal(false);
  protected readonly followers = signal(0);
  protected readonly followBusy = signal(false);
  protected readonly followError = signal<string | null>(null);

  // Students (trainee accounts) follow instructors.
  protected canFollow(): boolean {
    return this.auth.loggedIn() && this.auth.user()?.role === 'trainee';
  }

  protected toggleFollow(): void {
    const slug = this.profile()?.slug;
    if (!slug || this.followBusy()) return;
    this.followBusy.set(true);
    this.followError.set(null);
    const call = this.following() ? this.api.unfollowInstructor(slug) : this.api.followInstructor(slug);
    call.subscribe({
      next: (s) => {
        this.following.set(s.following);
        this.followers.set(s.followers);
        this.followBusy.set(false);
      },
      error: () => {
        this.followBusy.set(false);
        this.followError.set('Could not update follow. Please try again.');
      },
    });
  }

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.getInstructorBySlug(slug).subscribe({
      next: (p) => {
        this.profile.set(p);
        if (this.canFollow()) {
          this.api.getFollowStatus(p.slug).subscribe({
            next: (s) => {
              this.following.set(s.following);
              this.followers.set(s.followers);
            },
            error: () => undefined,
          });
        }
        this.api.getQuizzes({ instructor: p._id }).subscribe({
          next: (res) => {
            this.quizzes.set(res.quizzes);
            this.loading.set(false);
          },
          error: () => this.loading.set(false),
        });
      },
      error: () => this.loading.set(false),
    });
  }
}
