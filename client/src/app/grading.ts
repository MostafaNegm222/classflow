import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, MyAssignmentRow, SubmissionRow } from './api';
import { AuthService } from './auth';

interface Draft {
  grade: string;
  feedback: string;
}

// The instructor side of assignments: pick one of your assignments, read the
// submissions and save a grade with feedback. Saving again updates the grade.
@Component({
  selector: 'app-grading',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <header class="head">
        <h2>Grading</h2>
        <p>Pick an assignment, then grade each submission. Trainees see the grade and feedback on their assignments page.</p>
      </header>

      @if (!auth.loggedIn()) {
        <p class="state"><a routerLink="/login">Log in</a> with an instructor account to grade work.</p>
      } @else if (auth.user()?.role !== 'instructor') {
        <p class="state">Grading is for instructors. <a routerLink="/assignments">Go to your assignments</a> instead.</p>
      } @else if (loading()) {
        <p class="state">Loading...</p>
      } @else if (errorStatus() === 401) {
        <p class="state error">
          Your session has expired. <a routerLink="/login">Log in again</a> to keep grading.
        </p>
      } @else if (errorStatus() === 403) {
        <p class="state error">
          This account has no instructor profile yet, so it has no assignments.
          <a routerLink="/profile">Create your instructor profile</a>, then come back here.
        </p>
      } @else if (errorStatus()) {
        <p class="state error">
          Could not load your assignments.
          <button type="button" class="retry" (click)="load()">Try again</button>
        </p>
      } @else if (assignments().length === 0) {
        <p class="state">You have no assignments yet.</p>
      } @else {
        <label class="picker">
          Assignment
          <select [value]="selectedId() ?? ''" (change)="select($any($event.target).value)">
            @for (a of assignments(); track a._id) {
              <option [value]="a._id">
                {{ a.title }} ({{ a.submissions }} submitted, {{ a.graded }} graded)
              </option>
            }
          </select>
        </label>

        @if (subsLoading()) {
          <p class="state">Loading submissions...</p>
        } @else if (subsError()) {
          <p class="state error">Could not load the submissions for this assignment.</p>
        } @else if (submissions().length === 0) {
          <p class="state">No submissions on this assignment yet.</p>
        } @else {
          <table class="grid">
            <thead>
              <tr>
                <th>Trainee</th>
                <th>Work</th>
                <th>Grade</th>
                <th>Feedback</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (s of submissions(); track s._id) {
                <tr>
                  <td>
                    <span class="who">{{ s.user?.name || 'Trainee' }}</span>
                    <time class="when">{{ s.createdAt.slice(0, 10) }}</time>
                  </td>
                  <td class="work">
                    @if (s.text) {
                      <p>{{ s.text }}</p>
                    }
                    @if (s.link) {
                      <a [href]="s.link" target="_blank" rel="noopener">{{ s.link }}</a>
                    }
                  </td>
                  <td>
                    <input
                      class="grade-input"
                      type="number"
                      min="0"
                      max="100"
                      [value]="draftFor(s._id).grade"
                      (input)="setGrade(s._id, $any($event.target).value)"
                      [attr.aria-label]="'Grade for ' + (s.user?.name || 'trainee')"
                    />
                  </td>
                  <td>
                    <input
                      class="feedback-input"
                      type="text"
                      [value]="draftFor(s._id).feedback"
                      (input)="setFeedback(s._id, $any($event.target).value)"
                      placeholder="Optional feedback"
                      [attr.aria-label]="'Feedback for ' + (s.user?.name || 'trainee')"
                    />
                  </td>
                  <td class="actions">
                    <button type="button" class="btn small" [disabled]="savingId() === s._id" (click)="save(s)">
                      {{ savingId() === s._id ? 'Saving...' : (graded(s) ? 'Update grade' : 'Save grade') }}
                    </button>
                    @if (savedId() === s._id) {
                      <span class="saved">Saved</span>
                    }
                    @if (rowError()[s._id]) {
                      <span class="row-error">{{ rowError()[s._id] }}</span>
                    }
                  </td>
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
      max-width: 62rem;
    }
    .head h2 {
      margin: 0 0 0.4rem;
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }
    .head p {
      margin: 0 0 1.4rem;
      color: var(--muted);
    }
    .retry {
      margin-left: 0.5rem;
      padding: 0.2rem 0.7rem;
      border-radius: 999px;
      border: 1px solid var(--surface-border);
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: 0.85rem;
      cursor: pointer;
    }

    .retry:hover {
      border-color: var(--accent-2);
    }

    .state {
      color: var(--muted);
    }
    .state a {
      color: var(--accent-2);
    }
    .error,
    .row-error {
      color: var(--accent-3);
    }
    .picker {
      display: grid;
      gap: 0.4rem;
      margin-bottom: 1.2rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
      max-width: 26rem;
    }
    .grid {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
    }
    .grid th,
    .grid td {
      text-align: left;
      padding: 0.7rem 0.5rem;
      border-bottom: 1px solid var(--surface-border);
      vertical-align: top;
    }
    .grid th {
      color: var(--muted);
      font-weight: 600;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .who {
      display: block;
      font-weight: 600;
    }
    .when {
      color: var(--muted);
      font-size: 0.8rem;
    }
    .work p {
      margin: 0 0 0.3rem;
      white-space: pre-wrap;
    }
    .work a {
      color: var(--accent-2);
      word-break: break-all;
      font-size: 0.85rem;
    }
    .grade-input {
      width: 5rem;
    }
    .feedback-input {
      width: 100%;
      min-width: 10rem;
    }
    .actions {
      white-space: nowrap;
    }
    .btn {
      padding: 0.5rem 0.9rem;
      border: none;
      border-radius: 0.8rem;
      font-size: 0.85rem;
      font-weight: 700;
      font-family: inherit;
      color: #0b1023;
      background: linear-gradient(135deg, var(--accent), var(--accent-2));
      cursor: pointer;
    }
    .btn:disabled {
      opacity: 0.6;
      cursor: progress;
    }
    .saved {
      display: block;
      margin-top: 0.3rem;
      color: var(--accent-2);
      font-size: 0.8rem;
    }
    .row-error {
      display: block;
      margin-top: 0.3rem;
      font-size: 0.8rem;
    }
  `,
})
export class Grading implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly assignments = signal<MyAssignmentRow[]>([]);
  readonly loading = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly submissions = signal<SubmissionRow[]>([]);
  readonly subsLoading = signal(false);
  readonly subsError = signal(false);
  readonly errorStatus = signal<number | null>(null);
  readonly drafts = signal<Record<string, Draft>>({});
  readonly savingId = signal<string | null>(null);
  readonly savedId = signal<string | null>(null);
  readonly rowError = signal<Record<string, string>>({});

  ngOnInit(): void {
    this.load();
  }

  // Loads the instructor's own assignments. The status code is kept so the page
  // can say what went wrong instead of one generic "try later".
  load(): void {
    if (!this.auth.loggedIn() || this.auth.user()?.role !== 'instructor') return;
    this.errorStatus.set(null);
    this.loading.set(true);
    this.api.getMyAssignments().subscribe({
      next: (data) => {
        this.assignments.set(data.assignments);
        this.loading.set(false);
        if (data.assignments.length > 0) this.select(data.assignments[0]._id);
      },
      error: (err: { status?: number }) => {
        this.errorStatus.set(err?.status ?? 0);
        this.loading.set(false);
      },
    });
  }

  select(assignmentId: string): void {
    if (!assignmentId) return;
    this.selectedId.set(assignmentId);
    this.submissions.set([]);
    this.drafts.set({});
    this.rowError.set({});
    this.savedId.set(null);
    this.subsError.set(false);
    this.subsLoading.set(true);
    this.api.getAssignmentSubmissions(assignmentId).subscribe({
      next: (data) => {
        const drafts: Record<string, Draft> = {};
        for (const submission of data.submissions) {
          drafts[submission._id] = {
            grade: typeof submission.grade === 'number' ? String(submission.grade) : '',
            feedback: submission.feedback ?? '',
          };
        }
        this.submissions.set(data.submissions);
        this.drafts.set(drafts);
        this.subsLoading.set(false);
      },
      error: () => {
        this.subsError.set(true);
        this.subsLoading.set(false);
      },
    });
  }

  draftFor(submissionId: string): Draft {
    return this.drafts()[submissionId] ?? { grade: '', feedback: '' };
  }

  setGrade(submissionId: string, value: string): void {
    this.patchDraft(submissionId, { grade: value });
  }

  setFeedback(submissionId: string, value: string): void {
    this.patchDraft(submissionId, { feedback: value });
  }

  graded(submission: SubmissionRow): boolean {
    return typeof submission.grade === 'number';
  }

  save(submission: SubmissionRow): void {
    const draft = this.draftFor(submission._id);
    const grade = Number(draft.grade);
    if (draft.grade.trim() === '' || !Number.isFinite(grade) || grade < 0 || grade > 100) {
      this.rowError.update((errors) => ({ ...errors, [submission._id]: 'Enter a grade from 0 to 100' }));
      return;
    }
    this.savingId.set(submission._id);
    this.api.gradeSubmission(submission._id, { grade, feedback: draft.feedback.trim() }).subscribe({
      next: (updated) => {
        this.submissions.update((rows) =>
          rows.map((row) => (row._id === submission._id ? { ...row, ...updated } : row)),
        );
        this.savingId.set(null);
        this.savedId.set(submission._id);
      },
      error: () => {
        this.savingId.set(null);
        this.rowError.update((errors) => ({ ...errors, [submission._id]: 'Could not save the grade' }));
      },
    });
  }

  private patchDraft(submissionId: string, change: Partial<Draft>): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [submissionId]: { ...(drafts[submissionId] ?? { grade: '', feedback: '' }), ...change },
    }));
    if (this.rowError()[submissionId]) {
      this.rowError.update((errors) => {
        const next = { ...errors };
        delete next[submissionId];
        return next;
      });
    }
    if (this.savedId() === submissionId) this.savedId.set(null);
  }
}
