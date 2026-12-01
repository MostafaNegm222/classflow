import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService, NewQuizPayload, NewQuizQuestion, QuestionType } from './api';
import { AuthService, authErrorMessage } from './auth';

interface EditableQuestion {
  type: QuestionType;
  text: string;
  options: string[];
  correctIndex: number;
  correctIndexes: number[];
  accepted: string[];
  explanation: string;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  single: 'Single choice',
  multiple: 'Multiple choice (several correct)',
  truefalse: 'True / False',
  short: 'Short answer',
};

const blankQuestion = (type: QuestionType = 'single'): EditableQuestion => ({
  type,
  text: '',
  options: type === 'truefalse' ? ['True', 'False'] : type === 'short' ? [] : ['', ''],
  correctIndex: 0,
  correctIndexes: [],
  accepted: [''],
  explanation: '',
});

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
          <div class="panel">
            <label class="field">
              <span class="label">Title</span>
              <input type="text" [value]="title()" (input)="title.set($any($event.target).value)" placeholder="e.g. JavaScript Basics" />
            </label>
            <label class="field">
              <span class="label">Description</span>
              <textarea rows="2" [value]="description()" (input)="description.set($any($event.target).value)" placeholder="What does this quiz cover?"></textarea>
            </label>
            <label class="publish-row">
              <input type="checkbox" [checked]="published()" (change)="published.set($any($event.target).checked)" />
              <span>Publish right away (takers can see it, and your followers are notified)</span>
            </label>
          </div>

          <h3 class="section-title">Questions ({{ questions().length }})</h3>
          @for (question of questions(); track $index; let qi = $index) {
            <div class="qcard">
              <div class="qcard-head">
                <span class="qnum">Q{{ qi + 1 }}</span>
                <select
                  class="type-select"
                  [value]="question.type"
                  (change)="setType(qi, $any($event.target).value)"
                  [attr.aria-label]="'Type of question ' + (qi + 1)"
                >
                  @for (t of typeOptions; track t.value) {
                    <option [value]="t.value" [selected]="t.value === question.type">{{ t.label }}</option>
                  }
                </select>
                <span class="tools">
                  <button type="button" class="link-btn" [disabled]="qi === 0" (click)="moveQuestion(qi, -1)" aria-label="Move question up">Up</button>
                  <button type="button" class="link-btn" [disabled]="qi === questions().length - 1" (click)="moveQuestion(qi, 1)" aria-label="Move question down">Down</button>
                  <button type="button" class="link-btn" (click)="duplicateQuestion(qi)">Duplicate</button>
                  @if (questions().length > 1) {
                    <button type="button" class="link-btn danger" (click)="removeQuestion(qi)">Remove</button>
                  }
                </span>
              </div>

              <textarea
                class="qtext-input"
                rows="2"
                [value]="question.text"
                (input)="setQuestionText(qi, $any($event.target).value)"
                placeholder="Question text"
              ></textarea>

              @switch (question.type) {
                @case ('short') {
                  <div class="opts">
                    <span class="label">Accepted answers (case does not matter)</span>
                    @for (answer of question.accepted; track $index; let ai = $index) {
                      <div class="opt-row no-mark">
                        <input
                          type="text"
                          [value]="answer"
                          (input)="setAccepted(qi, ai, $any($event.target).value)"
                          [placeholder]="'Accepted answer ' + (ai + 1)"
                        />
                        @if (question.accepted.length > 1) {
                          <button type="button" class="link-btn danger" (click)="removeAccepted(qi, ai)" aria-label="Remove accepted answer">x</button>
                        }
                      </div>
                    }
                    <button type="button" class="link-btn" (click)="addAccepted(qi)">+ Add another accepted answer</button>
                  </div>
                }
                @case ('truefalse') {
                  <div class="opts">
                    <span class="label">Correct answer</span>
                    @for (option of question.options; track option; let oi = $index) {
                      <label class="opt-row fixed">
                        <input type="radio" [name]="'correct-' + qi" [checked]="question.correctIndex === oi" (change)="setCorrect(qi, oi)" />
                        <span>{{ option }}</span>
                      </label>
                    }
                  </div>
                }
                @default {
                  <div class="opts">
                    <span class="label">
                      {{ question.type === 'multiple' ? 'Options (tick every correct one)' : 'Options (mark the correct one)' }}
                    </span>
                    @for (option of question.options; track $index; let oi = $index) {
                      <div class="opt-row">
                        @if (question.type === 'multiple') {
                          <input
                            type="checkbox"
                            [checked]="question.correctIndexes.includes(oi)"
                            (change)="toggleCorrect(qi, oi)"
                            [attr.aria-label]="'Mark option ' + (oi + 1) + ' as correct'"
                          />
                        } @else {
                          <input
                            type="radio"
                            [name]="'correct-' + qi"
                            [checked]="question.correctIndex === oi"
                            (change)="setCorrect(qi, oi)"
                            [attr.aria-label]="'Mark option ' + (oi + 1) + ' as correct'"
                          />
                        }
                        <input
                          type="text"
                          [value]="option"
                          (input)="setOption(qi, oi, $any($event.target).value)"
                          [placeholder]="'Option ' + (oi + 1)"
                        />
                        @if (question.options.length > 2) {
                          <button type="button" class="link-btn danger" (click)="removeOption(qi, oi)" aria-label="Remove option">x</button>
                        }
                      </div>
                    }
                    <button type="button" class="link-btn" (click)="addOption(qi)">+ Add option</button>
                  </div>
                }
              }

              <label class="field">
                <span class="label">Explanation shown after grading (optional)</span>
                <input
                  type="text"
                  [value]="question.explanation"
                  (input)="setExplanation(qi, $any($event.target).value)"
                  placeholder="Why is that the right answer?"
                />
              </label>
            </div>
          }

          <button type="button" class="btn add-q" (click)="addQuestion()">+ Add question</button>

          @if (draftSaved()) {
            <p class="state" role="status">Draft saved. It stays hidden until you publish it.</p>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
            @if (needsProfile()) {
              <p class="state"><a routerLink="/profile">Create your instructor profile first</a></p>
            }
          }

          <div class="submit-row">
            <button type="button" class="btn primary" [disabled]="!valid() || busy()" (click)="submit()">
              {{ busy() ? 'Creating...' : 'Create quiz' }}
            </button>
            @if (!valid()) {
              <span class="hint">Give the quiz a title, and every question its text and a correct answer (two options for choice questions).</span>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    * {
      box-sizing: border-box;
    }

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
      width: 100%;
      max-width: 46rem;
    }

    .panel,
    .qcard {
      display: grid;
      gap: 0.9rem;
      padding: 1.1rem 1.25rem;
      border-radius: 1rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
      backdrop-filter: blur(12px);
    }

    .field {
      display: grid;
      gap: 0.4rem;
    }

    .label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--muted);
    }

    input[type='text'],
    textarea,
    select {
      width: 100%;
      min-width: 0;
      padding: 0.7rem 0.9rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      line-height: 1.4;
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease;
    }

    select option {
      color: #0b1023;
    }

    input[type='text']:focus-visible,
    textarea:focus-visible,
    select:focus-visible {
      outline: none;
      border-color: var(--accent-2);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.25);
    }

    textarea {
      resize: vertical;
    }

    .publish-row {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: start;
      gap: 0.6rem;
      font-size: 0.9rem;
      color: var(--muted);
    }

    .publish-row input,
    .opt-row input[type='radio'],
    .opt-row input[type='checkbox'] {
      accent-color: var(--accent-2);
      width: 1.1rem;
      height: 1.1rem;
      margin: 0.2rem 0 0;
    }

    .section-title {
      margin: 0.5rem 0 0;
      font-size: 0.9rem;
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .qcard-head {
      display: grid;
      grid-template-columns: auto minmax(10rem, 1fr);
      align-items: center;
      gap: 0.6rem 0.75rem;
    }

    .tools {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 1rem;
    }

    .qnum {
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      font-size: 0.75rem;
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
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 0.6rem;
    }

    .opt-row.no-mark {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .opt-row.fixed {
      grid-template-columns: auto 1fr;
      font-size: 0.95rem;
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

    .link-btn.danger {
      color: #fca5a5;
    }

    .link-btn:hover:not(:disabled) {
      text-decoration: underline;
    }

    .link-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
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

    .submit-row {
      display: grid;
      gap: 0.6rem;
      justify-items: start;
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

    @media (min-width: 40rem) {
      .qcard-head {
        grid-template-columns: auto minmax(12rem, 18rem) 1fr;
      }

      .tools {
        grid-column: auto;
        justify-content: flex-end;
      }
    }
  `,
})
export class QuizNew {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected readonly typeOptions = (Object.keys(TYPE_LABELS) as QuestionType[]).map((value) => ({
    value,
    label: TYPE_LABELS[value],
  }));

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
    return this.questions().every((q) => this.questionValid(q));
  });

  private questionValid(q: EditableQuestion): boolean {
    if (!q.text.trim()) return false;
    switch (q.type) {
      case 'short':
        return q.accepted.some((a) => a.trim());
      case 'truefalse':
        return true;
      case 'multiple':
        return (
          q.options.filter((o) => o.trim()).length >= 2 &&
          q.correctIndexes.some((i) => Boolean(q.options[i]?.trim()))
        );
      default:
        return q.options.filter((o) => o.trim()).length >= 2 && Boolean(q.options[q.correctIndex]?.trim());
    }
  }

  private updateQuestion(index: number, patch: Partial<EditableQuestion>): void {
    this.questions.update((qs) => qs.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  protected setQuestionText(qi: number, text: string): void {
    this.updateQuestion(qi, { text });
  }

  protected setExplanation(qi: number, explanation: string): void {
    this.updateQuestion(qi, { explanation });
  }

  // Changing the type keeps the question text and resets the answer key.
  protected setType(qi: number, type: QuestionType): void {
    const q = this.questions()[qi];
    if (q.type === type) return;
    const fresh = blankQuestion(type);
    const keepOptions = (type === 'single' || type === 'multiple') && q.options.length >= 2 && q.type !== 'truefalse';
    this.updateQuestion(qi, {
      type,
      options: keepOptions ? q.options : fresh.options,
      correctIndex: 0,
      correctIndexes: [],
      accepted: q.accepted,
    });
  }

  protected setOption(qi: number, oi: number, value: string): void {
    const options = [...this.questions()[qi].options];
    options[oi] = value;
    this.updateQuestion(qi, { options });
  }

  protected setCorrect(qi: number, oi: number): void {
    this.updateQuestion(qi, { correctIndex: oi });
  }

  protected toggleCorrect(qi: number, oi: number): void {
    const current = this.questions()[qi].correctIndexes;
    const next = current.includes(oi) ? current.filter((i) => i !== oi) : [...current, oi].sort((a, b) => a - b);
    this.updateQuestion(qi, { correctIndexes: next });
  }

  protected setAccepted(qi: number, ai: number, value: string): void {
    const accepted = [...this.questions()[qi].accepted];
    accepted[ai] = value;
    this.updateQuestion(qi, { accepted });
  }

  protected addAccepted(qi: number): void {
    this.updateQuestion(qi, { accepted: [...this.questions()[qi].accepted, ''] });
  }

  protected removeAccepted(qi: number, ai: number): void {
    this.updateQuestion(qi, { accepted: this.questions()[qi].accepted.filter((_, i) => i !== ai) });
  }

  protected addQuestion(): void {
    this.questions.update((qs) => [...qs, blankQuestion()]);
  }

  protected removeQuestion(qi: number): void {
    this.questions.update((qs) => qs.filter((_, i) => i !== qi));
  }

  protected duplicateQuestion(qi: number): void {
    this.questions.update((qs) => {
      const copy = { ...qs[qi], options: [...qs[qi].options], accepted: [...qs[qi].accepted], correctIndexes: [...qs[qi].correctIndexes] };
      return [...qs.slice(0, qi + 1), copy, ...qs.slice(qi + 1)];
    });
  }

  protected moveQuestion(qi: number, delta: number): void {
    const target = qi + delta;
    this.questions.update((qs) => {
      if (target < 0 || target >= qs.length) return qs;
      const next = [...qs];
      [next[qi], next[target]] = [next[target], next[qi]];
      return next;
    });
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
    const correctIndexes = q.correctIndexes.filter((i) => i !== oi).map((i) => (i > oi ? i - 1 : i));
    this.updateQuestion(qi, { options, correctIndex, correctIndexes });
  }

  private buildQuestion(q: EditableQuestion): NewQuizQuestion {
    const base = { type: q.type, text: q.text.trim(), explanation: q.explanation.trim() || undefined };
    if (q.type === 'short') {
      return { ...base, options: [], acceptedAnswers: q.accepted.map((a) => a.trim()).filter(Boolean) };
    }
    if (q.type === 'truefalse') {
      return { ...base, options: ['True', 'False'], correctIndex: q.correctIndex };
    }
    // Blank options are dropped, so the correct indexes are remapped to the kept ones.
    const kept = q.options
      .map((text, index) => ({ text: text.trim(), index }))
      .filter((o) => o.text.length > 0);
    const options = kept.map((o) => o.text);
    if (q.type === 'multiple') {
      const correctIndexes = kept.map((o, i) => (q.correctIndexes.includes(o.index) ? i : -1)).filter((i) => i >= 0);
      return { ...base, options, correctIndexes };
    }
    return { ...base, options, correctIndex: kept.findIndex((o) => o.index === q.correctIndex) };
  }

  private buildPayload(): NewQuizPayload {
    return {
      title: this.title().trim(),
      description: this.description().trim(),
      published: this.published(),
      questions: this.questions().map((q) => this.buildQuestion(q)),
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
