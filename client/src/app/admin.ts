import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';
import { QuestionType } from './api';
import {
  AdminApi,
  AdminQuestion,
  AdminQuiz,
  AdminQuizRow,
  AdminRole,
  AdminUser,
  AdminUserDetail,
} from './admin-api';

type Tab = 'trainee' | 'instructor' | 'quizzes';

// A destructive action waits here until the admin confirms it.
interface Pending {
  kind: 'user' | 'quiz' | 'question';
  id: string;
  index?: number;
  label: string;
}

// One question as the admin edits it: plain text boxes, converted when saving.
interface QuestionForm {
  index: number | null; // null = a new question
  type: QuestionType;
  text: string;
  optionsText: string; // one option per line
  correct: string; // single: option number, multiple: "1, 3", truefalse: "1" or "2"
  acceptedText: string; // one accepted answer per line
  explanation: string;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  single: 'Single choice',
  multiple: 'Multiple choice',
  truefalse: 'True / False',
  short: 'Short answer',
};

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

export function formToQuestion(f: QuestionForm): AdminQuestion {
  const base = { type: f.type, text: f.text.trim(), explanation: f.explanation.trim() };
  if (f.type === 'short') return { ...base, options: [], acceptedAnswers: lines(f.acceptedText) };
  if (f.type === 'truefalse') {
    return { ...base, options: ['True', 'False'], correctIndex: f.correct.trim() === '2' ? 1 : 0 };
  }
  const options = lines(f.optionsText);
  const numbers = f.correct.split(',').map((n) => Number(n.trim()) - 1);
  if (f.type === 'multiple') return { ...base, options, correctIndexes: numbers.filter((n) => Number.isInteger(n)) };
  return { ...base, options, correctIndex: numbers[0] };
}

export function questionToForm(q: AdminQuestion, index: number): QuestionForm {
  const type = q.type ?? 'single';
  let correct = '';
  if (type === 'multiple') correct = (q.correctIndexes ?? []).map((i) => i + 1).join(', ');
  else if (type !== 'short') correct = String((q.correctIndex ?? 0) + 1);
  return {
    index,
    type,
    text: q.text,
    optionsText: type === 'single' || type === 'multiple' ? q.options.join('\n') : '',
    correct,
    acceptedText: (q.acceptedAnswers ?? []).join('\n'),
    explanation: q.explanation ?? '',
  };
}

const blankForm = (): QuestionForm => ({
  index: null,
  type: 'single',
  text: '',
  optionsText: '',
  correct: '1',
  acceptedText: '',
  explanation: '',
});

@Component({
  selector: 'app-admin',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <h2>Admin</h2>
      @if (!isAdmin()) {
        <p class="state">This page is for administrators only. <a routerLink="/">Back to quizzes</a></p>
      } @else {
        <div class="tabs" role="tablist">
          <button type="button" role="tab" [class.on]="tab() === 'trainee'" (click)="open('trainee')">Students</button>
          <button type="button" role="tab" [class.on]="tab() === 'instructor'" (click)="open('instructor')">Instructors</button>
          <button type="button" role="tab" [class.on]="tab() === 'quizzes'" (click)="open('quizzes')">Quizzes</button>
        </div>
        @if (notice()) {
          <p class="ok" role="status">{{ notice() }}</p>
        }
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        }

        @if (pending(); as p) {
          <div class="confirm" role="alertdialog" aria-label="Confirm delete">
            <p>
              Delete <strong>{{ p.label }}</strong>?
              @if (p.kind === 'user') { This also removes their attempts, submissions and, for an instructor, their quizzes and assignments. }
              @if (p.kind === 'quiz') { This also removes every attempt on it. }
              This cannot be undone.
            </p>
            <button type="button" class="danger" (click)="confirmDelete()">Yes, delete</button>
            <button type="button" (click)="pending.set(null)">Cancel</button>
          </div>
        }

        @if (tab() !== 'quizzes') {
          @if (loading()) {
            <p class="state">Loading...</p>
          } @else if (users().length === 0) {
            <p class="state">No {{ tab() === 'trainee' ? 'students' : 'instructors' }} yet.</p>
          } @else {
            <ul class="list">
              @for (u of users(); track u._id) {
                <li>
                  <div class="who">
                    <strong>{{ u.name }}</strong>
                    <span class="mail">{{ u.email }}</span>
                    <span class="tag" [class.warn]="!u.emailVerified">{{ u.emailVerified ? 'verified' : 'not verified' }}</span>
                  </div>
                  <div class="acts">
                    @if (!u.emailVerified) {
                      <button type="button" (click)="verify(u)">Verify</button>
                    }
                    <button type="button" (click)="editUser(u)">Edit</button>
                    <button type="button" (click)="changeRole(u)">
                      {{ u.role === 'instructor' ? 'Make student' : 'Make instructor' }}
                    </button>
                    <button type="button" (click)="sendReset(u)">Send password reset</button>
                    <button type="button" class="danger" (click)="askDelete('user', u._id, u.name)">Delete</button>
                  </div>
                </li>
              }
            </ul>
          }
          @if (editing(); as e) {
            <form class="edit" (submit)="saveUser($event)">
              <h3>Edit {{ e.email }}</h3>
              <label>Name <input name="name" [value]="e.name" (input)="field('name', $event)" /></label>
              <label>Email <input name="email" type="email" [value]="e.email" (input)="field('email', $event)" /></label>
              @if (e.profile) {
                <label>Headline <input name="headline" [value]="e.profile.headline" (input)="field('headline', $event)" /></label>
                <label>Bio <textarea name="bio" rows="3" [value]="e.profile.bio" (input)="field('bio', $event)"></textarea></label>
              }
              <p class="hint">Changing the email marks it as not verified, cancels old links and sessions, and sends a verification link to the new address.</p>
              <p class="hint">Passwords are never shown or set here. Use "Send password reset" to email the owner a link.</p>
              <button type="submit">Save</button>
              <button type="button" (click)="editing.set(null)">Close</button>
            </form>
          }
        } @else {
          @if (loading()) {
            <p class="state">Loading...</p>
          } @else if (quizzes().length === 0) {
            <p class="state">No quizzes yet.</p>
          } @else {
            <ul class="list">
              @for (q of quizzes(); track q.id) {
                <li>
                  <div class="who">
                    <strong>{{ q.title }}</strong>
                    <span class="mail">{{ q.owner ? q.owner.name + ' (' + q.owner.email + ')' : 'no owner' }}</span>
                    <span class="tag" [class.warn]="!q.published">{{ q.published ? 'published' : 'draft' }}</span>
                    <span class="tag">{{ q.questionCount }} questions</span>
                  </div>
                  <div class="acts">
                    <button type="button" (click)="manage(q.id)">Manage</button>
                    <button type="button" class="danger" (click)="askDelete('quiz', q.id, q.title)">Delete</button>
                  </div>
                </li>
              }
            </ul>
          }
          @if (quiz(); as z) {
            <div class="edit">
              <h3>{{ z.title }}</h3>
              <label>Title <input name="qtitle" [value]="z.title" (input)="quizField('title', $event)" /></label>
              <label>Description <textarea name="qdesc" rows="2" [value]="z.description" (input)="quizField('description', $event)"></textarea></label>
              <div class="acts">
                <button type="button" (click)="saveQuiz()">Save title and description</button>
                <button type="button" (click)="togglePublished()">{{ z.published ? 'Unpublish' : 'Publish' }}</button>
                <button type="button" (click)="quiz.set(null); form.set(null)">Close</button>
              </div>
              <ol class="qs">
                @for (q of z.questions; track $index) {
                  <li>
                    <span>{{ q.text }} <em class="tag">{{ typeLabel(q.type) }}</em></span>
                    <span class="acts">
                      <button type="button" (click)="editQuestion(q, $index)">Edit</button>
                      <button type="button" class="danger" (click)="askDelete('question', z._id, 'question ' + ($index + 1), $index)">Remove</button>
                    </span>
                  </li>
                }
              </ol>
              <button type="button" (click)="newQuestion()">Add a question</button>
              @if (form(); as f) {
                <form class="edit" (submit)="saveQuestion($event)">
                  <h4>{{ f.index === null ? 'New question' : 'Edit question ' + (f.index + 1) }}</h4>
                  <label>Type
                    <select name="type" (change)="formField('type', $event)">
                      @for (t of types; track t) {
                        <option [value]="t" [selected]="f.type === t">{{ typeLabel(t) }}</option>
                      }
                    </select>
                  </label>
                  <label>Question <input name="text" [value]="f.text" (input)="formField('text', $event)" /></label>
                  @if (f.type === 'single' || f.type === 'multiple') {
                    <label>Options, one per line <textarea name="options" rows="4" [value]="f.optionsText" (input)="formField('optionsText', $event)"></textarea></label>
                  }
                  @if (f.type === 'short') {
                    <label>Accepted answers, one per line <textarea name="accepted" rows="3" [value]="f.acceptedText" (input)="formField('acceptedText', $event)"></textarea></label>
                  } @else {
                    <label>
                      {{ f.type === 'multiple' ? 'Correct option numbers, for example 1, 3' : f.type === 'truefalse' ? 'Correct answer (1 = True, 2 = False)' : 'Correct option number' }}
                      <input name="correct" [value]="f.correct" (input)="formField('correct', $event)" />
                    </label>
                  }
                  <label>Explanation (optional) <input name="explanation" [value]="f.explanation" (input)="formField('explanation', $event)" /></label>
                  <button type="submit">Save question</button>
                  <button type="button" (click)="form.set(null)">Cancel</button>
                </form>
              }
            </div>
          }
        }
      }
    </section>
  `,
  styles: `
    .box { max-width: 60rem; }
    h2 { font-size: clamp(1.6rem, 4vw, 2.2rem); font-weight: 800; }
    .state, .hint { color: var(--muted); }
    .tabs { display: flex; gap: 0.5rem; margin: 1rem 0; flex-wrap: wrap; }
    button { cursor: pointer; padding: 0.4rem 0.8rem; border-radius: 0.6rem; border: 1px solid var(--surface-border); background: var(--surface); color: var(--text); }
    button.on { border-color: var(--accent-2); }
    button.danger { border-color: var(--accent-3); color: var(--accent-3); }
    .list, .qs { list-style: none; padding: 0; display: grid; gap: 0.6rem; }
    .qs { list-style: decimal inside; }
    .list li, .qs li { display: flex; justify-content: space-between; gap: 0.8rem; flex-wrap: wrap; align-items: center; padding: 0.7rem 1rem; border-radius: 0.8rem; background: var(--surface); border: 1px solid var(--surface-border); }
    .who { display: grid; gap: 0.15rem; }
    .mail { color: var(--muted); font-size: 0.85rem; }
    .acts { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .tag { font-size: 0.75rem; color: var(--accent-2); }
    .tag.warn { color: var(--accent-3); }
    .ok { color: var(--accent-2); }
    .err { color: var(--accent-3); }
    .confirm { margin: 1rem 0; padding: 0.8rem 1rem; border: 1px solid var(--accent-3); border-radius: 0.8rem; display: grid; gap: 0.5rem; justify-items: start; }
    .edit { margin-top: 1rem; display: grid; gap: 0.6rem; }
    /* Same label treatment as the other dashboard forms. */
    .edit label { display: grid; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; color: var(--muted); }
    /* Buttons inside the question form sit at their own width, like the rest. */
    .edit form button { justify-self: start; }

  `,
})
export class Admin implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly auth = inject(AuthService);

  protected readonly types: QuestionType[] = ['single', 'multiple', 'truefalse', 'short'];
  protected readonly tab = signal<Tab>('trainee');
  protected readonly users = signal<AdminUser[]>([]);
  protected readonly quizzes = signal<AdminQuizRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly notice = signal('');
  protected readonly error = signal('');
  protected readonly pending = signal<Pending | null>(null);
  protected readonly editing = signal<AdminUserDetail | null>(null);
  protected readonly quiz = signal<AdminQuiz | null>(null);
  protected readonly form = signal<QuestionForm | null>(null);

  protected isAdmin(): boolean {
    return this.auth.user()?.role === 'admin';
  }

  protected typeLabel(t?: QuestionType): string {
    return TYPE_LABELS[t ?? 'single'];
  }

  ngOnInit(): void {
    if (this.isAdmin()) this.open('trainee');
  }

  protected open(tab: Tab): void {
    this.tab.set(tab);
    this.notice.set('');
    this.error.set('');
    this.pending.set(null);
    this.editing.set(null);
    this.quiz.set(null);
    this.form.set(null);
    this.loading.set(true);
    if (tab === 'quizzes') {
      this.api.quizzes().subscribe({
        next: (r) => { this.quizzes.set(r.quizzes); this.loading.set(false); },
        error: (e) => this.fail(e, 'Could not load quizzes'),
      });
    } else {
      this.api.users(tab as AdminRole).subscribe({
        next: (r) => { this.users.set(r.users); this.loading.set(false); },
        error: (e) => this.fail(e, 'Could not load users'),
      });
    }
  }

  private fail(e: unknown, fallback: string): void {
    this.loading.set(false);
    this.notice.set('');
    this.error.set(authErrorMessage(e, fallback));
  }

  private done(message: string): void {
    this.error.set('');
    this.notice.set(message);
  }

  private reload(): void {
    const keepNotice = this.notice();
    this.open(this.tab());
    this.notice.set(keepNotice);
  }

  // ---- users ----
  protected verify(u: AdminUser): void {
    this.api.verifyUser(u._id).subscribe({
      next: () => { this.done(`${u.email} is now verified.`); this.reload(); },
      error: (e) => this.fail(e, 'Could not verify this user'),
    });
  }

  protected sendReset(u: AdminUser): void {
    this.api.sendReset(u._id).subscribe({
      next: (r) => this.done(`A password reset email was sent to ${r.email}.`),
      error: (e) => this.fail(e, 'Could not send the reset email'),
    });
  }

  // Swap an account between the two public roles. Admins never appear in these lists.
  protected changeRole(u: AdminUser): void {
    const role: AdminRole = u.role === 'instructor' ? 'trainee' : 'instructor';
    this.api.setRole(u._id, role).subscribe({
      next: (r) => {
        this.done(`${r.email} is now ${r.role === 'instructor' ? 'an instructor' : 'a student'}.`);
        this.reload();
      },
      error: (e) => this.fail(e, 'Could not change this role'),
    });
  }

  protected editUser(u: AdminUser): void {
    this.api.user(u._id).subscribe({
      next: (d) => { this.editing.set(d); this.error.set(''); },
      error: (e) => this.fail(e, 'Could not load this profile'),
    });
  }

  protected field(name: 'name' | 'email' | 'headline' | 'bio', ev: Event): void {
    const value = (ev.target as HTMLInputElement).value;
    const cur = this.editing();
    if (!cur) return;
    if (name === 'name' || name === 'email') this.editing.set({ ...cur, [name]: value });
    else if (cur.profile) this.editing.set({ ...cur, profile: { ...cur.profile, [name]: value } });
  }

  protected saveUser(ev: Event): void {
    ev.preventDefault();
    const e = this.editing();
    if (!e) return;
    const data: Record<string, unknown> = { name: e.name, email: e.email };
    if (e.profile) {
      data['headline'] = e.profile.headline;
      data['bio'] = e.profile.bio;
    }
    this.api.updateUser(e.id, data).subscribe({
      next: (r) => {
        this.editing.set(null);
        let msg = 'Profile saved.';
        if (r && r.verificationSent === true) msg += ' The new email is not verified yet; a verification link was sent to it.';
        if (r && r.verificationSent === false) msg += ' The new email is not verified yet, but the link could not be sent. The user can use "Resend link".';
        this.done(msg);
        this.reload();
      },
      error: (err) => this.fail(err, 'Could not save this profile'),
    });
  }

  // ---- delete with confirm ----
  protected askDelete(kind: Pending['kind'], id: string, label: string, index?: number): void {
    this.pending.set({ kind, id, label, index });
  }

  protected confirmDelete(): void {
    const p = this.pending();
    if (!p) return;
    this.pending.set(null);
    if (p.kind === 'user') {
      this.api.deleteUser(p.id).subscribe({
        next: () => { this.done(`Deleted ${p.label}.`); this.reload(); },
        error: (e) => this.fail(e, 'Could not delete this user'),
      });
    } else if (p.kind === 'quiz') {
      this.api.deleteQuiz(p.id).subscribe({
        next: () => { this.quiz.set(null); this.done(`Deleted ${p.label}.`); this.reload(); },
        error: (e) => this.fail(e, 'Could not delete this quiz'),
      });
    } else {
      this.api.removeQuestion(p.id, p.index ?? -1).subscribe({
        next: (q) => { this.quiz.set(q); this.done(`Removed ${p.label}.`); },
        error: (e) => this.fail(e, 'Could not remove this question'),
      });
    }
  }

  // ---- quizzes ----
  protected manage(id: string): void {
    this.api.quiz(id).subscribe({
      next: (q) => { this.quiz.set(q); this.form.set(null); this.error.set(''); },
      error: (e) => this.fail(e, 'Could not load this quiz'),
    });
  }

  protected quizField(name: 'title' | 'description', ev: Event): void {
    const cur = this.quiz();
    if (cur) this.quiz.set({ ...cur, [name]: (ev.target as HTMLInputElement).value });
  }

  protected saveQuiz(): void {
    const q = this.quiz();
    if (!q) return;
    this.api.updateQuiz(q._id, { title: q.title, description: q.description }).subscribe({
      next: (r) => { this.quiz.set(r); this.done('Quiz saved.'); },
      error: (e) => this.fail(e, 'Could not save this quiz'),
    });
  }

  protected togglePublished(): void {
    const q = this.quiz();
    if (!q) return;
    this.api.updateQuiz(q._id, { published: !q.published }).subscribe({
      next: (r) => { this.quiz.set(r); this.done(r.published ? 'Quiz published.' : 'Quiz unpublished.'); },
      error: (e) => this.fail(e, 'Could not change this quiz'),
    });
  }

  protected newQuestion(): void {
    this.form.set(blankForm());
  }

  protected editQuestion(q: AdminQuestion, index: number): void {
    this.form.set(questionToForm(q, index));
  }

  protected formField(name: keyof QuestionForm, ev: Event): void {
    const cur = this.form();
    if (cur) this.form.set({ ...cur, [name]: (ev.target as HTMLInputElement).value });
  }

  protected saveQuestion(ev: Event): void {
    ev.preventDefault();
    const f = this.form();
    const z = this.quiz();
    if (!f || !z) return;
    const payload = formToQuestion(f);
    const call = f.index === null ? this.api.addQuestion(z._id, payload) : this.api.updateQuestion(z._id, f.index, payload);
    call.subscribe({
      next: (r) => { this.quiz.set(r); this.form.set(null); this.done('Question saved.'); },
      error: (e) => this.fail(e, 'Could not save this question'),
    });
  }
}
