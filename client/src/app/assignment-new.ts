import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from './api';
import { AuthService } from './auth';

// Instructors create an assignment here. Publishing it makes it show up on the
// trainee assignments page, where work can be submitted and then graded.
@Component({
  selector: 'app-assignment-new',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <header class="head">
        <h2>New assignment</h2>
        <p>Publish an assignment and trainees can submit their work from the assignments page.</p>
      </header>

      @if (!auth.loggedIn()) {
        <p class="state"><a routerLink="/login">Log in</a> with an instructor account to create assignments.</p>
      } @else if (auth.user()?.role !== 'instructor') {
        <p class="state">Only instructors can create assignments. <a routerLink="/assignments">See the assignments</a>.</p>
      } @else {
        <form (submit)="$event.preventDefault(); submit()">
          <label>
            Title
            <input
              type="text"
              [value]="title()"
              (input)="title.set($any($event.target).value)"
              placeholder="Build a REST API"
            />
          </label>
          <label>
            Brief
            <textarea
              rows="5"
              [value]="brief()"
              (input)="brief.set($any($event.target).value)"
              placeholder="What should the trainee do?"
            ></textarea>
          </label>
          <label>
            Due date (optional)
            <input type="date" [value]="dueDate()" (input)="dueDate.set($any($event.target).value)" />
          </label>
          <label class="check">
            <input
              type="checkbox"
              [checked]="published()"
              (change)="published.set($any($event.target).checked)"
            />
            Publish it now
          </label>

          @if (error()) {
            <p class="state error">{{ error() }}</p>
          }

          <button type="submit" class="btn" [disabled]="saving()">
            {{ saving() ? 'Creating...' : 'Create assignment' }}
          </button>
        </form>
      }
    </section>
  `,
  styles: `
    .box {
      max-width: 40rem;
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
    form {
      display: grid;
      gap: 1rem;
    }
    label {
      display: grid;
      gap: 0.4rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
    }
    input[type='text'],
    input[type='date'],
    textarea {
      padding: 0.7rem 0.9rem;
      border-radius: 0.7rem;
      border: 1px solid var(--surface-border);
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      font-size: 0.95rem;
      font-family: inherit;
      resize: vertical;
    }
    input:focus-visible,
    textarea:focus-visible {
      outline: none;
      border-color: var(--accent-2);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.25);
    }
    .check {
      grid-template-columns: auto 1fr;
      align-items: center;
      gap: 0.6rem;
      font-weight: 500;
      color: var(--text);
    }
    .check input {
      accent-color: var(--accent-2);
      width: 1.1rem;
      height: 1.1rem;
    }
    .btn {
      justify-self: start;
      padding: 0.75rem 1.2rem;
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
  `,
})
export class AssignmentNew {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly title = signal('');
  readonly brief = signal('');
  readonly dueDate = signal('');
  readonly published = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  submit(): void {
    const title = this.title().trim();
    if (!title) {
      this.error.set('Give the assignment a title.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.api
      .createAssignment({
        title,
        brief: this.brief().trim(),
        dueDate: this.dueDate() ? new Date(this.dueDate()).toISOString() : null,
        published: this.published(),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.router.navigate(['/grading']);
        },
        error: () => {
          this.saving.set(false);
          this.error.set('Could not create the assignment. Please try again.');
        },
      });
  }
}
