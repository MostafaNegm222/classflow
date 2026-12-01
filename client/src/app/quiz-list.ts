import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, Quiz } from './api';

@Component({
  selector: 'app-quiz-list',
  imports: [RouterLink],
  template: `
    <section class="hero rise-in">
      <h2>Learn it. <span class="grad">Quiz it.</span> Own it.</h2>
      <p>
        ClassFlow turns a teacher's questions into a fast, friendly quiz
        experience. Pick a published quiz below and see how far you get.
      </p>
    </section>

    @if (loading()) {
      <p class="state">Loading quizzes...</p>
    } @else if (error()) {
      <p class="state error">Could not load quizzes. Please try again later.</p>
    } @else if (quizzes().length === 0) {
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
            @if (quiz.instructor?.slug) {
              <a class="byline" [routerLink]="['/instructors', quiz.instructor?.slug]">Instructor profile</a>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .hero {
      padding: 2.5rem 0 2rem;
    }

    .hero h2 {
      margin: 0 0 0.75rem;
      font-size: clamp(2rem, 5vw, 3rem);
      font-weight: 800;
      line-height: 1.1;
    }

    .grad {
      background: linear-gradient(90deg, var(--accent-2), var(--accent-3));
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .hero p {
      margin: 0;
      max-width: 34rem;
      color: var(--muted);
      font-size: 1.05rem;
    }

    .byline {
      position: relative;
      z-index: 1;
      display: inline-block;
      margin-top: 0.6rem;
      margin-left: 0.6rem;
      font-size: 0.78rem;
      color: var(--muted);
      text-decoration: none;
    }

    .byline:hover {
      color: var(--accent-2);
      text-decoration: underline;
    }

    .state {
      color: var(--muted);
    }

    .error {
      color: #fca5a5;
    }

    .quiz-grid {
      list-style: none;
      margin: 1.5rem 0 0;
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
export class QuizList implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly quizzes = signal<Quiz[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);

  ngOnInit(): void {
    this.api.getQuizzes().subscribe({
      next: (response) => {
        this.quizzes.set(response.quizzes);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
