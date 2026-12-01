import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, InstructorProfile, Quiz } from './api';

@Component({
  selector: 'app-instructor-profile',
  imports: [RouterLink],
  template: `
    <p class="back rise-in"><a routerLink="/">&larr; All quizzes</a></p>
    @if (loading()) {
      <p class="state">Loading profile...</p>
    } @else if (profile(); as p) {
      <header class="head rise-in">
        <h2>{{ p.user?.name || 'Instructor' }}</h2>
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
      color: var(--accent-2);
      font-weight: 600;
    }

    .bio {
      margin: 0.75rem 0 0;
      color: var(--muted);
    }

    .chips {
      list-style: none;
      margin: 1rem 0 0;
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

  protected readonly profile = signal<InstructorProfile | null>(null);
  protected readonly quizzes = signal<Quiz[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.getInstructorBySlug(slug).subscribe({
      next: (p) => {
        this.profile.set(p);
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
