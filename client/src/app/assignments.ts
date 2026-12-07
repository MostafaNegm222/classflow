import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, Assignment, MySubmission } from './api';
import { AuthService } from './auth';

// The trainee view of assignments: every published assignment with its due date
// and brief, and a panel to submit or update your own work. A submission shows
// its grade and feedback once the instructor who owns the assignment grades it.
@Component({
  selector: 'app-assignments',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <header class="head">
        <h2>Assignments</h2>
        <p>Submit your work here. Your grade and feedback appear once an instructor grades it.</p>
      </header>

      @if (loading()) {
        <p class="state">Loading...</p>
      } @else if (error()) {
        <p class="state error">Could not load the assignments. Please try again later.</p>
      } @else if (assignments().length === 0) {
        <p class="state">No assignments have been published yet.</p>
      } @else {
        <ul class="list">
          @for (a of assignments(); track a._id) {
            <li class="item">
              <h3>{{ a.title }}</h3>
              @if (a.dueDate) {
                <p class="due">Due <time>{{ a.dueDate.slice(0, 10) }}</time></p>
              }
              @if (a.brief) {
                <p class="brief">{{ a.brief }}</p>
              }

              @if (!auth.loggedIn()) {
                <p class="state"><a routerLink="/login">Log in</a> to submit your work.</p>
              } @else {
                @if (mineFor(a._id); as sub) {
                  <p class="status">
                    <span class="submitted">Submitted {{ sub.createdAt.slice(0, 10) }}</span>
                    @if (graded(sub)) {
                      <strong class="grade">{{ sub.grade }}%</strong>
                      @if (sub.feedback) {
                        <span class="feedback">{{ sub.feedback }}</span>
                      }
                    } @else {
                      <span class="pending">Awaiting grading</span>
                    }
                  </p>
                }

                @if (openId() === a._id) {
                  <div class="form">
                    <label>
                      Your work
                      <textarea
                        rows="4"
                        [value]="draftText()"
                        (input)="draftText.set($any($event.target).value)"
                        placeholder="Write your answer here, or paste a link below"
                      ></textarea>
                    </label>
                    <label>
                      Link (optional)
                      <input
                        type="url"
                        [value]="draftLink()"
                        (input)="draftLink.set($any($event.target).value)"
                        placeholder="https://..."
                      />
                    </label>
                    @if (submitError()) {
                      <p class="state error">{{ submitError() }}</p>
                    }
                    <div class="actions">
                      <button type="button" class="btn" [disabled]="saving()" (click)="submit(a._id)">
                        {{ saving() ? 'Saving...' : 'Submit work' }}
                      </button>
                      <button type="button" class="link-btn" (click)="close()">Cancel</button>
                    </div>
                  </div>
                } @else {
                  <button type="button" class="btn small" (click)="open(a._id)">
                    {{ mineFor(a._id) ? 'Edit your submission' : 'Submit work' }}
                  </button>
                }
              }
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .box {
      max-width: 46rem;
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
    .state {
      color: var(--muted);
    }
    .state a {
      color: var(--accent-2);
    }
    .error {
      color: var(--accent-3);
    }
    .list {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 1rem;
    }
    .item {
      padding: 1.1rem 1.2rem;
      border-radius: 0.9rem;
      border: 1px solid var(--surface-border);
      background: var(--surface);
    }
    .item h3 {
      margin: 0 0 0.3rem;
      font-size: 1.1rem;
    }
    .due {
      margin: 0 0 0.5rem;
      font-size: 0.85rem;
      color: var(--muted);
    }
    .brief {
      margin: 0 0 0.8rem;
      color: var(--text);
      line-height: 1.5;
    }
    .status {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.6rem;
      margin: 0 0 0.8rem;
      font-size: 0.9rem;
    }
    .submitted {
      color: var(--muted);
    }
    .grade {
      color: var(--accent-2);
      font-size: 1.1rem;
    }
    .feedback {
      color: var(--text);
    }
    .pending {
      color: var(--muted);
      font-style: italic;
    }
    .form {
      display: grid;
      gap: 0.8rem;
      margin-top: 0.6rem;
    }
    label {
      display: grid;
      gap: 0.4rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
    }
    textarea,
    input[type='url'] {
      padding: 0.7rem 0.9rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      resize: vertical;
    }
    textarea:focus-visible,
    input[type='url']:focus-visible {
      outline: none;
      border-color: var(--accent-2);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.25);
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.8rem;
    }
    .btn {
      padding: 0.7rem 1.1rem;
      border: none;
      border-radius: 0.8rem;
      font-size: 0.95rem;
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
    .btn.small {
      padding: 0.5rem 0.9rem;
      font-size: 0.85rem;
    }
    .link-btn {
      border: none;
      background: none;
      color: var(--muted);
      font-family: inherit;
      font-size: 0.9rem;
      cursor: pointer;
      padding: 0;
    }
    .link-btn:hover {
      color: var(--accent-2);
    }
  `,
})
export class Assignments implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly assignments = signal<Assignment[]>([]);
  readonly mine = signal<MySubmission[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly openId = signal<string | null>(null);
  readonly draftText = signal('');
  readonly draftLink = signal('');
  readonly saving = signal(false);
  readonly submitError = signal('');

  ngOnInit(): void {
    this.loading.set(true);
    this.api.getAssignments().subscribe({
      next: (data) => {
        this.assignments.set(data.assignments);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
    if (this.auth.loggedIn()) this.loadMine();
  }

  private loadMine(): void {
    this.api.getMySubmissions().subscribe({
      next: (data) => this.mine.set(data.submissions),
      error: () => this.mine.set([]),
    });
  }

  mineFor(assignmentId: string): MySubmission | undefined {
    return this.mine().find((submission) => this.assignmentIdOf(submission) === assignmentId);
  }

  graded(submission: MySubmission): boolean {
    return typeof submission.grade === 'number';
  }

  open(assignmentId: string): void {
    const existing = this.mineFor(assignmentId);
    this.draftText.set(existing?.text ?? '');
    this.draftLink.set(existing?.link ?? '');
    this.submitError.set('');
    this.openId.set(assignmentId);
  }

  close(): void {
    this.openId.set(null);
    this.submitError.set('');
  }

  submit(assignmentId: string): void {
    const text = this.draftText().trim();
    const link = this.draftLink().trim();
    if (!text && !link) {
      this.submitError.set('Add some text or a link before submitting.');
      return;
    }
    this.saving.set(true);
    this.submitError.set('');
    this.api.submitAssignment(assignmentId, { text, link }).subscribe({
      next: () => {
        this.saving.set(false);
        this.openId.set(null);
        this.loadMine();
      },
      error: () => {
        this.saving.set(false);
        this.submitError.set('Could not save your submission. Please try again.');
      },
    });
  }

  private assignmentIdOf(submission: MySubmission): string {
    const assignment = submission.assignment;
    return typeof assignment === 'string' ? assignment : (assignment?._id ?? '');
  }
}
