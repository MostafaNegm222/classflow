import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, Quiz, QuizAttemptRow, QuizQuestionStat } from './api';
import { AuthService } from './auth';

// Instructor view: who took this quiz and what they scored, plus the same
// table as a CSV for the gradebook. The server checks ownership; this page
// only decides what to show.
@Component({
  selector: 'app-quiz-results',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <a class="back" routerLink="/">Back to quizzes</a>

      @if (!auth.loggedIn()) {
        <h2>Quiz results</h2>
        <p class="state"><a routerLink="/login">Log in</a> to see the results of your quizzes.</p>
      } @else if (loading()) {
        <p class="state">Loading...</p>
      } @else if (error()) {
        <h2>Quiz results</h2>
        <p class="state error">{{ error() }}</p>
      } @else if (quiz(); as q) {
        <header class="head">
          <div>
            <h2>{{ q.title }}</h2>
            <p class="state">Attempts by trainees, newest first.</p>
          </div>
          <button type="button" class="export" (click)="exportCsv()" [disabled]="exporting() || attempts().length === 0">
            {{ exporting() ? 'Preparing...' : 'Export CSV' }}
          </button>
        </header>

        @if (exportError()) {
          <p class="state error">{{ exportError() }}</p>
        }

        @if (attempts().length === 0) {
          <p class="state">Nobody has taken this quiz yet.</p>
        } @else {
          <ul class="totals">
            <li><strong>{{ attempts().length }}</strong><span>attempts</span></li>
            <li><strong>{{ average() }}%</strong><span>average score</span></li>
            <li><strong>{{ best() }}%</strong><span>best score</span></li>
          </ul>

          <table class="grid">
            <thead>
              <tr>
                <th>Student</th>
                <th>Score</th>
                <th>Correct</th>
                <th>Submitted</th>
              </tr>
            </thead>
            <tbody>
              @for (row of attempts(); track row._id) {
                <tr>
                  <td>{{ row.user?.name || 'Deleted account' }}</td>
                  <td>{{ row.scorePercent }}%</td>
                  <td>{{ row.correct }} / {{ row.total }}</td>
                  <td><time>{{ row.createdAt.slice(0, 10) }}</time></td>
                </tr>
              }
            </tbody>
          </table>

          @if (questionStats().length > 0) {
            <h3>Question breakdown</h3>
            <p class="state">Share of answers that were right, per question.</p>
            <ul class="breakdown">
              @for (stat of questionStats(); track stat.index) {
                <li>
                  <div class="breakdown__text">{{ stat.index + 1 }}. {{ stat.text }}</div>
                  <div class="bar"><span [style.width.%]="stat.percent"></span></div>
                  <div class="breakdown__num">{{ stat.percent }}% <small>({{ stat.correct }}/{{ stat.answered }})</small></div>
                </li>
              }
            </ul>
          }
        }
      }
    </section>
  `,
  styles: `
    .box {
      max-width: 46rem;
    }
    .back {
      display: inline-block;
      margin-bottom: 0.8rem;
      color: var(--accent-2);
      font-size: 0.9rem;
    }
    .head {
      display: flex;
      gap: 1rem;
      align-items: start;
      justify-content: space-between;
      flex-wrap: wrap;
    }
    h2 {
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
      margin: 0 0 0.3rem;
    }
    .state {
      color: var(--muted);
    }
    .state.error {
      color: #b3261e;
    }
    .state a {
      color: var(--accent-2);
    }
    .export {
      border: 1px solid #d8d8d8;
      border-radius: 999px;
      padding: 0.55rem 1.1rem;
      background: transparent;
      font: inherit;
      cursor: pointer;
    }
    .export:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .totals {
      list-style: none;
      padding: 0;
      margin: 1.2rem 0 1.6rem;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
      gap: 1rem;
    }
    .totals li {
      border: 1px solid #d8d8d8;
      border-radius: 12px;
      padding: 0.8rem;
    }
    .totals strong {
      display: block;
      font-size: 1.4rem;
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
      padding: 0.5rem 0.4rem;
      border-bottom: 1px solid #eee;
    }
    h3 { margin: 2rem 0 0.2rem; font-size: 1.1rem; }
    .breakdown { list-style: none; padding: 0; margin: 0.8rem 0 0; display: grid; gap: 0.7rem; }
    .breakdown li { display: grid; grid-template-columns: 1fr 6rem 5rem; gap: 0.8rem; align-items: center; font-size: 0.95rem; }
    .breakdown__text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar { height: 0.5rem; border-radius: 999px; background: #eee; overflow: hidden; }
    .bar span { display: block; height: 100%; background: #2f5d50; }
    .breakdown__num { text-align: right; font-variant-numeric: tabular-nums; }
    .breakdown__num small { color: var(--muted); }
    @media (max-width: 34rem) {
      .breakdown li { grid-template-columns: 1fr 4rem; }
      .breakdown__text { grid-column: 1 / -1; white-space: normal; }
    }
  `,
})
export class QuizResults implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly quiz = signal<Quiz | null>(null);
  protected readonly attempts = signal<QuizAttemptRow[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly questionStats = signal<QuizQuestionStat[]>([]);
  protected readonly exporting = signal(false);
  protected readonly exportError = signal<string | null>(null);

  protected readonly average = computed(() => {
    const rows = this.attempts();
    if (rows.length === 0) return 0;
    const total = rows.reduce((sum, row) => sum + row.scorePercent, 0);
    return Math.round((total / rows.length) * 10) / 10;
  });

  protected readonly best = computed(() => {
    const rows = this.attempts();
    return rows.length === 0 ? 0 : Math.max(...rows.map((row) => row.scorePercent));
  });

  ngOnInit(): void {
    if (!this.auth.loggedIn()) {
      this.loading.set(false);
      return;
    }
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.api.getQuizBySlug(slug).subscribe({
      next: (quiz) => {
        this.quiz.set(quiz);
        this.loadAttempts(quiz._id);
      },
      error: () => {
        this.error.set('Could not load this quiz.');
        this.loading.set(false);
      },
    });
  }

  private loadAttempts(quizId: string): void {
    this.api.getQuizAttempts(quizId).subscribe({
      next: (result) => {
        this.attempts.set(result.attempts);
        this.loading.set(false);
        this.loadBreakdown(quizId);
      },
      error: () => {
        this.error.set('Only the instructor who owns this quiz can see its results.');
        this.loading.set(false);
      },
    });
  }

  // The breakdown is a bonus: if it fails, the attempts table still stands.
  private loadBreakdown(quizId: string): void {
    this.api.getQuizAnalysis(quizId).subscribe({
      next: (analysis) => this.questionStats.set(analysis.questions),
      error: () => this.questionStats.set([]),
    });
  }

  protected exportCsv(): void {
    const quiz = this.quiz();
    if (!quiz || this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set(null);
    this.api.downloadQuizAttemptsCsv(quiz._id).subscribe({
      next: (blob) => {
        this.save(blob, `quiz-${quiz.slug || 'quiz'}-attempts.csv`);
        this.exporting.set(false);
      },
      error: () => {
        this.exportError.set('Could not export the results. Please try again.');
        this.exporting.set(false);
      },
    });
  }

  private save(blob: Blob, filename: string): void {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }
}
