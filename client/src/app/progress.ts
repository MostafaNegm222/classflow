import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, TraineeProgress } from './api';
import { AuthService } from './auth';

@Component({
  selector: 'app-progress',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <h2>Your progress</h2>
      @if (!auth.loggedIn()) {
        <p class="state"><a routerLink="/login">Log in</a> to see your progress.</p>
      } @else if (loading()) {
        <p class="state">Loading...</p>
      } @else if (error()) {
        <p class="state error">Could not load your progress. Please try again later.</p>
      } @else if (progress(); as p) {
        @if (p.totalQuizzes === 0) {
          <p class="state">
            No attempts yet. <a routerLink="/">Take a quiz</a> and your scores will show up here.
          </p>
        } @else {
          <ul class="totals">
            <li><strong>{{ p.totalQuizzes }}</strong><span>quizzes attempted</span></li>
            <li><strong>{{ p.totalAttempts }}</strong><span>attempts</span></li>
            <li><strong>{{ p.averageBestScore }}%</strong><span>average best score</span></li>
          </ul>
          <table class="grid">
            <thead>
              <tr>
                <th>Quiz</th>
                <th>Attempts</th>
                <th>Best</th>
                <th>Latest</th>
                <th>Last attempt</th>
              </tr>
            </thead>
            <tbody>
              @for (row of p.quizzes; track row.quizId) {
                <tr>
                  <td>
                    @if (row.slug) {
                      <a [routerLink]="['/quizzes', row.slug]">{{ row.title }}</a>
                    } @else {
                      {{ row.title }}
                    }
                  </td>
                  <td>{{ row.attempts }}</td>
                  <td>{{ row.bestScore }}%</td>
                  <td>{{ row.lastScore }}%</td>
                  <td><time>{{ row.lastAttemptAt.slice(0, 10) }}</time></td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    </section>
  `,
  styles: `
    .box {
      max-width: 46rem;
    }
    h2 {
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }
    .state {
      color: var(--muted);
    }
    .state a,
    .grid a {
      color: var(--accent-2);
    }
    .totals {
      list-style: none;
      padding: 0;
      margin: 1.2rem 0 1.6rem;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
      gap: 0.8rem;
    }
    .totals li {
      display: grid;
      gap: 0.2rem;
      padding: 0.9rem 1rem;
      border-radius: 0.8rem;
      background: var(--surface);
    }
    .totals strong {
      font-size: 1.6rem;
      line-height: 1;
    }
    .totals span {
      color: var(--muted);
      font-size: 0.85rem;
    }
    .grid {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.95rem;
    }
    .grid th,
    .grid td {
      text-align: left;
      padding: 0.6rem 0.5rem;
      border-bottom: 1px solid var(--line, rgba(255, 255, 255, 0.12));
    }
    .grid th {
      color: var(--muted);
      font-weight: 600;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
  `,
})
export class Progress implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly progress = signal<TraineeProgress | null>(null);
  readonly loading = signal(false);
  readonly error = signal(false);

  ngOnInit(): void {
    if (!this.auth.loggedIn()) return;
    this.loading.set(true);
    this.api.getMyProgress().subscribe({
      next: (data) => {
        this.progress.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
