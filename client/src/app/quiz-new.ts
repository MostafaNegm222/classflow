import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, NewQuizPayload } from './api';
import { AuthService, authErrorMessage } from './auth';

interface EditableQuestion {
  text: string;
  options: string[];
  correctIndex: number;
}

const blankQuestion = (): EditableQuestion => ({ text: '', options: ['', ''], correctIndex: 0 });

@Component({
  selector: 'app-quiz-new',
  imports: [RouterLink],
  template: `
    <p class="back rise-in"><a routerLink="/">&larr; All quizzes</a></p>
    <section class="rise-in">
      <h2>Create a quiz</h2>

      @if (!auth.loggedIn()) {
        <p class="state"><a routerLink="/login">Log in</a> as an instructor to create quizzes.</p>
      } @else if (auth.user()?.role !== 'instructor') {
        <p class="error">Only instructor accounts can create quizzes.</p>
      } @else {
        <div class="form">
          <label class="field">
            Title
            <input type="text" [value]="title()" (input)="title.set($any($event.target).value)" placeholder="e.g. JavaScript Basics" />
          </label>
          <label class="field">
            Description
            <textarea rows="2" [value]="description()" (input)="description.set($any($event.target).value)" placeholder="What does this quiz cover?"></textarea>
          </label>
          <label class="publish-row">
            <input type="checkbox" [checked]="published()" (change)="published.set($any($event.target).checked)" />
            Publish right away (takers can see it)
          </label>

          <h3 class="section-title">Questions</h3>
          @for (question of questions(); track $index; let qi = $index) {
            <div class="qcard">
              <div class="qcard-head">
                <span class="qnum">Q{{ qi + 1 }}</span>
                @if (questions().length > 1) {
                  <button type="button" class="link-btn" (click)="removeQuestion(qi)">Remove</button>
                }
              </div>
              <input
                type="text"
                class="qtext-input"
                [value]="question.text"
                (input)="setQuestionText(qi, $any($event.target).value)"
                placeholder="Question text"
              />
              <div class="opts">
                @for (option of question.options; track $index; let oi = $index) {
                  <div class="opt-row">
                    <input
                      type="radio"
                      [name]="'correct-' + qi"
                      [checked]="question.correctIndex === oi"
                      (change)="setCorrect(qi, oi)"
                      [attr.aria-label]="'Mark option ' + (oi + 1) + ' as correct'"
                    />
                    <input
                      type="text"
                      [value]="option"
                      (input)="setOption(qi, oi, $any($event.target).value)"
                      [placeholder]="'Option ' + (oi + 1)"
                    />
                    @if (question.options.length > 2) {
                      <button type="button" class="link-btn" (click)="removeOption(qi, oi)">x</button>
                    }
                  </div>
                }
              </div>
              <p class="hint">The marked option is the correct answer.</p>
              <button type="button" class="link-btn" (click)="addOption(qi)">+ Add option</button>
            </div>
          }

          <button type="button" class="btn" (click)="addQuestion()">+ Add question</button>

          @if (draftSaved()) {
            <p class="state" role="status">Draft saved. It stays hidden until you publish it.</p>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
            @if (needsProfile()) {
              <p class="state"><a routerLink="/profile">Create your instructor profile first</a></p>
            }
          }

          <button type="button" class="btn primary" [disabled]="!valid() || busy()" (click)="submit()">
            {{ busy() ? 'Creating...' : 'Create quiz' }}
          </button>
          @if (!valid()) {
            <span class="hint">Give the quiz a title and every question a text, at least two options, and a correct answer.</span>
          }
        </div>
      }
    </section>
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

    h2 {
      margin: 0.5rem 0 1.25rem;
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }

    .form {
      display: grid;
      gap: 1rem;
      max-width: 40rem;
    }

    .field {
      display: grid;
      gap: 0.4rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
    }

    input[type='text'],
    textarea {
      padding: 0.7rem 0.9rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease;
    }

    input[type='text']:focus-visible,
    textarea:focus-visible {
      outline: none;
      border-color: var(--accent-2);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.25);
    }

    textarea {
      resize: vertical;
    }

    .publish-row {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      font-size: 0.9rem;
      color: var(--muted);
    }

    .publish-row input {
      accent-color: var(--accent-2);
    }

    .section-title {
      margin: 0.5rem 0 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .qcard {
      padding: 1rem 1.25rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
      backdrop-filter: blur(12px);
      display: grid;
      gap: 0.7rem;
    }

    .qcard-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .qnum {
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent-2), var(--accent));
    }

    .opts {
      display: grid;
      gap: 0.5rem;
    }

    .opt-row {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 0.6rem;
    }

    .opt-row input[type='radio'] {
      accent-color: var(--accent-2);
    }

    .hint {
      margin: 0;
      color: var(--muted);
      font-size: 0.8rem;
    }

    .link-btn {
      padding: 0;
      border: none;
      background: none;
      color: var(--accent-2);
      font-size: 0.85rem;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      justify-self: start;
    }

    .link-btn:hover {
      text-decoration: underline;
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
      justify-self: start;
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

    .state {
      color: var(--muted);
    }

    .state a {
      color: var(--accent-2);
    }

    .error {
      color: #fca5a5;
    }
  `,
})
export class QuizNew {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly published = signal(true);
  protected readonly questions = signal<EditableQuestion[]>([blankQuestion()]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly needsProfile = signal(false);
  protected readonly draftSaved = signal(false);

  protected readonly valid = computed(() => {
    if (!this.title().trim()) return false;
    return this.questions().every((q) => {
      if (!q.text.trim()) return false;
      const filled = q.options.filter((o) => o.trim());
      if (filled.length < 2) return false;
      return Boolean(q.options[q.correctIndex]?.trim());
    });
  });

  private updateQuestion(index: number, patch: Partial<EditableQuestion>): void {
    this.questions.update((qs) => qs.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  protected setQuestionText(qi: number, text: string): void {
    this.updateQuestion(qi, { text });
  }

  protected setOption(qi: number, oi: number, value: string): void {
    const options = [...this.questions()[qi].options];
    options[oi] = value;
    this.updateQuestion(qi, { options });
  }

  protected setCorrect(qi: number, oi: number): void {
    this.updateQuestion(qi, { correctIndex: oi });
  }

  protected addQuestion(): void {
    this.questions.update((qs) => [...qs, blankQuestion()]);
  }

  protected removeQuestion(qi: number): void {
    this.questions.update((qs) => qs.filter((_, i) => i !== qi));
  }

  protected addOption(qi: number): void {
    const options = [...this.questions()[qi].options, ''];
    this.updateQuestion(qi, { options });
  }

  protected removeOption(qi: number, oi: number): void {
    const q = this.questions()[qi];
    const options = q.options.filter((_, i) => i !== oi);
    let correctIndex = q.correctIndex;
    if (correctIndex === oi) correctIndex = 0;
    else if (correctIndex > oi) correctIndex -= 1;
    this.updateQuestion(qi, { options, correctIndex });
  }

  private buildPayload(): NewQuizPayload {
    return {
      title: this.title().trim(),
      description: this.description().trim(),
      published: this.published(),
      questions: this.questions().map((q) => {
        const kept = q.options
          .map((text, index) => ({ text: text.trim(), index }))
          .filter((o) => o.text.length > 0);
        return {
          text: q.text.trim(),
          options: kept.map((o) => o.text),
          correctIndex: kept.findIndex((o) => o.index === q.correctIndex),
        };
      }),
    };
  }

  protected submit(): void {
    if (!this.valid() || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.needsProfile.set(false);
    this.draftSaved.set(false);
    this.api.createQuiz(this.buildPayload()).subscribe({
      next: (quiz) => {
        if (this.published()) {
          this.router.navigate(['/quizzes', quiz.slug]);
        } else {
          // Unpublished quizzes are not visible on the public routes, so stay here.
          this.busy.set(false);
          this.draftSaved.set(true);
        }
      },
      error: (err) => {
        this.busy.set(false);
        const message = authErrorMessage(err, 'Could not create the quiz. Please try again.');
        this.error.set(message);
        if (message.toLowerCase().includes('instructor profile')) this.needsProfile.set(true);
      },
    });
  }
}
