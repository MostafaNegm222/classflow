import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Answer, ApiService, GradeResult, Quiz } from './api';
import { AuthService, authErrorMessage } from './auth';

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
        @if (q.instructor?.slug) {
          <a class="byline" [routerLink]="['/instructors', q.instructor?.slug]">About the instructor</a>
        }
        @if (ownsQuiz()) {
          <a class="byline" [routerLink]="['/quizzes', q.slug, 'results']">Results and CSV export</a>
        }
      </header>

      @if (result(); as r) {
        <section class="score rise-in" [class.passed]="r.scorePercent >= 50">
          <p class="score-line">
            You scored <strong>{{ r.correct }}/{{ r.total }}</strong> ({{ r.scorePercent }}%)
          </p>
          <div class="score-actions">
            <button type="button" class="btn" (click)="retake()">Retake quiz</button>
          </div>
        </section>
      }

      <ol class="questions">
        @for (question of q.questions; track $index; let qi = $index) {
          <li
            class="qcard rise-in"
            [class.correct]="graded(qi) === true"
            [class.incorrect]="graded(qi) === false"
            [style.animation-delay]="(qi + 1) * 100 + 'ms'"
          >
            <p class="qtext">
              <span class="qnum">Q{{ qi + 1 }}</span>
              {{ question.text }}
              @if (graded(qi) === true) {
                <span class="verdict ok">Correct</span>
              } @else if (graded(qi) === false) {
                <span class="verdict bad">Wrong</span>
              }
            </p>
            @if (mode() === 'view') {
              @if (question.type === 'short') {
                <p class="kind">Short answer</p>
              } @else {
                @if (question.type === 'multiple') {
                  <p class="kind">Choose all that apply</p>
                }
                <ul class="options">
                  @for (option of question.options; track option) {
                    <li>{{ option }}</li>
                  }
                </ul>
              }
            } @else if (question.type === 'short') {
              <input
                type="text"
                class="short-input"
                [value]="shortValue(qi)"
                [disabled]="mode() === 'done'"
                (input)="setShort(qi, $any($event.target).value)"
                placeholder="Type your answer"
                [attr.aria-label]="'Answer for question ' + (qi + 1)"
              />
            } @else if (question.type === 'multiple') {
              <p class="kind">Choose all that apply</p>
              <div class="choices" role="group" [attr.aria-label]="'Question ' + (qi + 1)">
                @for (option of question.options; track option) {
                  <button
                    type="button"
                    class="choice"
                    role="checkbox"
                    [attr.aria-checked]="isPicked(qi, $index)"
                    [class.selected]="isPicked(qi, $index)"
                    [disabled]="mode() === 'done'"
                    (click)="toggle(qi, $index)"
                  >
                    {{ option }}
                  </button>
                }
              </div>
            } @else {
              <div class="choices" role="radiogroup" [attr.aria-label]="'Question ' + (qi + 1)">
                @for (option of question.options; track option) {
                  <button
                    type="button"
                    class="choice"
                    role="radio"
                    [attr.aria-checked]="answers()[qi] === $index"
                    [class.selected]="answers()[qi] === $index"
                    [disabled]="mode() === 'done'"
                    (click)="choose(qi, $index)"
                  >
                    {{ option }}
                  </button>
                }
              </div>
            }
            @if (explanation(qi); as why) {
              <p class="why">{{ why }}</p>
            }
          </li>
        }
      </ol>

      @if (mode() === 'view') {
        @if (auth.loggedIn()) {
          <div class="take-bar rise-in">
            <button type="button" class="btn primary" (click)="start()">Take this quiz</button>
          </div>
        } @else {
          <p class="note rise-in">
            <a routerLink="/login">Log in</a> or <a routerLink="/signup">sign up</a> to take this
            quiz and get instant grading.
          </p>
        }
      } @else if (mode() === 'take') {
        @if (submitError()) {
          <p class="error" role="alert">{{ submitError() }}</p>
        }
        <div class="take-bar">
          <button
            type="button"
            class="btn primary"
            [disabled]="!allAnswered() || submitting()"
            (click)="submit()"
          >
            {{ submitting() ? 'Grading...' : 'Submit answers' }}
          </button>
          @if (!allAnswered()) {
            <span class="hint">Answer every question to submit.</span>
          }
        </div>
      }
    } @else {
      <p class="state error">Quiz not found.</p>
    }
  `,
  styles: `
    .kind {
      margin: 0 0 0.5rem;
      font-size: 0.8rem;
      color: var(--muted);
    }

    .why {
      margin: 0.6rem 0 0;
      font-size: 0.85rem;
      color: var(--muted);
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

    .byline {
      display: inline-block;
      margin-top: 0.6rem;
      font-size: 0.85rem;
      color: var(--accent-2);
      text-decoration: none;
    }

    .byline:hover {
      text-decoration: underline;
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
      transition:
        border-color 0.25s ease,
        box-shadow 0.25s ease;
    }

    .qcard:hover {
      border-color: rgba(139, 92, 246, 0.5);
    }

    .qcard.correct {
      border-color: rgba(52, 211, 153, 0.6);
      box-shadow: 0 0 18px rgba(52, 211, 153, 0.15);
    }

    .qcard.incorrect {
      border-color: rgba(248, 113, 113, 0.6);
      box-shadow: 0 0 18px rgba(248, 113, 113, 0.15);
    }

    .qtext {
      margin: 0;
      font-weight: 600;
      display: flex;
      align-items: baseline;
      gap: 0.6rem;
      flex-wrap: wrap;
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

    .verdict {
      margin-left: auto;
      padding: 0.15rem 0.6rem;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .verdict.ok {
      color: #34d399;
      border: 1px solid rgba(52, 211, 153, 0.5);
    }

    .verdict.bad {
      color: #f87171;
      border: 1px solid rgba(248, 113, 113, 0.5);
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

    .choices {
      margin-top: 0.9rem;
      display: grid;
      gap: 0.5rem;
    }

    .choice {
      padding: 0.6rem 0.95rem;
      border-radius: 0.6rem;
      text-align: left;
      font-size: 0.95rem;
      font-family: inherit;
      color: var(--muted);
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--surface-border);
      cursor: pointer;
      transition:
        border-color 0.2s ease,
        color 0.2s ease,
        transform 0.2s ease,
        background 0.2s ease;
    }

    .choice:hover:not(:disabled) {
      border-color: rgba(34, 211, 238, 0.5);
      color: var(--text);
      transform: translateX(4px);
    }

    .choice.selected {
      color: var(--text);
      border-color: var(--accent-2);
      background: rgba(34, 211, 238, 0.12);
    }

    .choice:disabled {
      cursor: default;
    }

    .take-bar {
      margin-top: 1.75rem;
      display: flex;
      align-items: center;
      gap: 0.9rem;
    }

    .hint {
      color: var(--muted);
      font-size: 0.85rem;
    }

    .btn {
      padding: 0.7rem 1.4rem;
      border-radius: 0.8rem;
      border: 1px solid var(--surface-border);
      font-size: 0.95rem;
      font-weight: 700;
      font-family: inherit;
      color: var(--text);
      background: var(--surface);
      cursor: pointer;
      transition:
        transform 0.2s ease,
        box-shadow 0.2s ease,
        opacity 0.2s ease;
    }

    .btn.primary {
      border: none;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .btn:hover:not(:disabled) {
      transform: translateY(-2px);
      box-shadow: 0 10px 26px rgba(139, 92, 246, 0.4);
    }

    .btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .score {
      margin-bottom: 1.5rem;
      padding: 1.25rem 1.5rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid rgba(248, 113, 113, 0.5);
      backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .score.passed {
      border-color: rgba(52, 211, 153, 0.55);
    }

    .score-line {
      margin: 0;
      font-size: 1.1rem;
    }

    .note {
      margin-top: 2rem;
      color: var(--muted);
    }

    .note a {
      color: var(--accent-2);
      text-decoration: none;
      font-weight: 600;
    }

    .note a:hover {
      text-decoration: underline;
    }
  `,
})
export class QuizDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly quiz = signal<Quiz | null>(null);
  protected readonly loading = signal(true);
  protected readonly mode = signal<'view' | 'take' | 'done'>('view');
  protected readonly answers = signal<(Answer | null)[]>([]);
  protected readonly result = signal<GradeResult | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);

  // Only the instructor who owns the quiz sees the results link; the server
  // checks the same thing again when the page asks for the attempts.
  protected readonly ownsQuiz = computed(() => {
    const quiz = this.quiz();
    const user = this.auth.user();
    return Boolean(quiz?.instructor?.slug && user?.slug && quiz.instructor.slug === user.slug);
  });

  protected readonly allAnswered = computed(() => {
    const picked = this.answers();
    return picked.length > 0 && picked.every((a) => this.hasAnswer(a));
  });

  private hasAnswer(a: Answer | null): boolean {
    if (a === null) return false;
    if (Array.isArray(a)) return a.length > 0;
    if (typeof a === 'string') return a.trim().length > 0;
    return true;
  }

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

  protected start(): void {
    this.result.set(null);
    this.submitError.set(null);
    this.answers.set(Array(this.quiz()?.questions.length ?? 0).fill(null));
    this.mode.set('take');
  }

  protected choose(questionIndex: number, optionIndex: number): void {
    if (this.mode() !== 'take') return;
    const next = [...this.answers()];
    next[questionIndex] = optionIndex;
    this.answers.set(next);
  }

  protected toggle(questionIndex: number, optionIndex: number): void {
    if (this.mode() !== 'take') return;
    const current = this.answers()[questionIndex];
    const picked = Array.isArray(current) ? current : [];
    const next = picked.includes(optionIndex)
      ? picked.filter((i) => i !== optionIndex)
      : [...picked, optionIndex].sort((a, b) => a - b);
    const all = [...this.answers()];
    all[questionIndex] = next;
    this.answers.set(all);
  }

  protected isPicked(questionIndex: number, optionIndex: number): boolean {
    const current = this.answers()[questionIndex];
    return Array.isArray(current) && current.includes(optionIndex);
  }

  protected setShort(questionIndex: number, value: string): void {
    if (this.mode() !== 'take') return;
    const all = [...this.answers()];
    all[questionIndex] = value;
    this.answers.set(all);
  }

  protected shortValue(questionIndex: number): string {
    const current = this.answers()[questionIndex];
    return typeof current === 'string' ? current : '';
  }

  protected explanation(questionIndex: number): string | null {
    const r = this.result();
    if (!r) return null;
    return r.perQuestion.find((p) => p.question === questionIndex)?.explanation ?? null;
  }

  protected graded(questionIndex: number): boolean | null {
    const r = this.result();
    if (!r) return null;
    return r.perQuestion.find((p) => p.question === questionIndex)?.correct ?? null;
  }

  protected submit(): void {
    const q = this.quiz();
    if (!q || !this.allAnswered() || this.submitting()) return;
    this.submitting.set(true);
    this.submitError.set(null);
    this.api.gradeQuiz(q._id, this.answers() as Answer[]).subscribe({
      next: (r) => {
        this.submitting.set(false);
        this.result.set(r);
        this.mode.set('done');
      },
      error: (err) => {
        this.submitting.set(false);
        this.submitError.set(authErrorMessage(err, 'Could not grade your answers. Please try again.'));
      },
    });
  }

  protected retake(): void {
    this.start();
  }
}
