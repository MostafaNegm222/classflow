import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, Quiz } from './api';

@Component({
  selector: 'app-quiz-detail',
  imports: [RouterLink],
  template: `
    <p class="back rise-in"><a routerLink="/">&larr; All quizzes</a></p>
    @if (loading()) {
      <p class="state">Loading quiz...</p>
    } @else if (quiz(); as q) {
      <header class="head rise-in">
        <h2>{{ q.title }}</h2>
        @if (q.description) {
          <p>{{ q.description }}</p>
        }
      </header>
      <ol class="questions">
        @for (question of q.questions; track question.text) {
          <li class="qcard rise-in" [style.animation-delay]="($index + 1) * 100 + 'ms'">
            <p class="qtext">
              <span class="qnum">Q{{ $index + 1 }}</span>
              {{ question.text }}
            </p>
            <ul class="options">
              @for (option of question.options; track option) {
                <li>{{ option }}</li>
              }
            </ul>
          </li>
        }
      </ol>
      <p class="note">Answering and grading need login, which is the next step for this frontend.</p>
    } @else {
      <p class="state error">Quiz not found.</p>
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
      margin: 1rem 0 1.75rem;
    }

    .head h2 {
      margin: 0 0 0.5rem;
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }

    .head p {
      margin: 0;
      color: var(--muted);
    }

    .state {
      color: var(--muted);
    }

    .error {
      color: #fca5a5;
    }

    .questions {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 1rem;
    }

    .qcard {
      padding: 1.25rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
      backdrop-filter: blur(12px);
      transition: border-color 0.25s ease;
    }

    .qcard:hover {
      border-color: rgba(139, 92, 246, 0.5);
    }

    .qtext {
      margin: 0;
      font-weight: 600;
      display: flex;
      align-items: baseline;
      gap: 0.6rem;
    }

    .qnum {
      flex-shrink: 0;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .options {
      list-style: none;
      margin: 0.9rem 0 0;
      padding: 0;
      display: grid;
      gap: 0.5rem;
    }

    .options li {
      padding: 0.55rem 0.9rem;
      border-radius: 0.6rem;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--surface-border);
      color: var(--muted);
      transition:
        border-color 0.2s ease,
        color 0.2s ease,
        transform 0.2s ease;
    }

    .options li:hover {
      border-color: rgba(34, 211, 238, 0.5);
      color: var(--text);
      transform: translateX(4px);
    }

    .note {
      margin-top: 2rem;
      color: var(--muted);
      font-style: italic;
    }
  `,
})
export class QuizDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  protected readonly quiz = signal<Quiz | null>(null);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.getQuizBySlug(slug).subscribe({
      next: (q) => {
        this.quiz.set(q);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
