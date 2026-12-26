import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { QuizResults } from './quiz-results';

function signIn(role: 'instructor' | 'trainee' = 'instructor') {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem(
    'classflow_user',
    JSON.stringify({ id: 'u1', name: 'Sam', email: 'sam@example.com', role, slug: 'sam' }),
  );
}

const quiz = {
  _id: 'q1',
  title: 'HTML Basics',
  description: '',
  slug: 'html-basics',
  questions: [],
  instructor: { slug: 'sam' },
};

describe('QuizResults', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [QuizResults],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'html-basics' } } } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('asks logged-out visitors to log in and makes no request', () => {
    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Log in');
    http.expectNone((r) => r.url.includes('/attempts'));
  });

  it('lists attempts with a count, average and best score', () => {
    signIn();
    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/html-basics')).flush(quiz);
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/attempts') && r.method === 'GET').flush({
      count: 2,
      attempts: [
        { _id: 'a1', user: { name: 'Mona Ali', slug: 'mona-ali' }, correct: 9, total: 10, scorePercent: 90, createdAt: '2026-12-20T10:00:00.000Z' },
        { _id: 'a2', user: { name: 'Ali', slug: 'ali' }, correct: 6, total: 10, scorePercent: 60, createdAt: '2026-12-21T10:00:00.000Z' },
      ],
    });
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/analysis')).flush({
      quizId: 'q1',
      title: 'HTML Basics',
      attempts: 2,
      questions: [
        { index: 0, text: 'Which one is a string?', type: 'single', answered: 2, correct: 1, percent: 50 },
        { index: 1, text: 'Which are arrays?', type: 'multiple', answered: 2, correct: 2, percent: 100 },
      ],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('HTML Basics');
    expect(text).toContain('75%');
    expect(text).toContain('Question breakdown');
    expect(text).toContain('1. Which one is a string?');
    expect(text).toContain('50%');
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Mona Ali');
    expect(rows[0].textContent).toContain('9 / 10');
    expect(rows[0].textContent).toContain('2026-12-20');
  });

  it('shows an empty state and disables the export when nobody has taken the quiz', () => {
    signIn();
    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/html-basics')).flush(quiz);
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/attempts')).flush({ count: 0, attempts: [] });
    http
      .expectOne((r) => r.url.endsWith('/quizzes/q1/analysis'))
      .flush({ quizId: 'q1', title: 'HTML Basics', attempts: 0, questions: [] });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nobody has taken this quiz yet');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.export');
    expect(button.disabled).toBe(true);
  });

  it('explains a refused request instead of showing an empty table', () => {
    signIn('trainee');
    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/html-basics')).flush(quiz);
    http
      .expectOne((r) => r.url.endsWith('/quizzes/q1/attempts'))
      .flush({ message: 'nope' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Only the instructor who owns this quiz');
  });

  it('keeps the attempts table when the breakdown request fails', () => {
    signIn();
    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/html-basics')).flush(quiz);
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/attempts')).flush({
      count: 1,
      attempts: [
        { _id: 'a1', user: { name: 'Mona', slug: 'mona' }, correct: 10, total: 10, scorePercent: 100, createdAt: '2026-12-20T10:00:00.000Z' },
      ],
    });
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/analysis')).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Mona');
    expect(text).not.toContain('Question breakdown');
  });

  it('asks the server for the csv and hands the blob to the browser', () => {
    signIn();
    const createObjectURL = vi.fn(() => 'blob:quiz');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });

    const fixture = TestBed.createComponent(QuizResults);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/html-basics')).flush(quiz);
    http.expectOne((r) => r.url.endsWith('/quizzes/q1/attempts')).flush({
      count: 1,
      attempts: [
        { _id: 'a1', user: { name: 'Mona', slug: 'mona' }, correct: 10, total: 10, scorePercent: 100, createdAt: '2026-12-20T10:00:00.000Z' },
      ],
    });
    http
      .expectOne((r) => r.url.endsWith('/quizzes/q1/analysis'))
      .flush({ quizId: 'q1', title: 'HTML Basics', attempts: 1, questions: [] });
    fixture.detectChanges();

    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.export');
    expect(button.disabled).toBe(false);
    button.click();

    const request = http.expectOne((r) => r.url.endsWith('/quizzes/q1/attempts.csv'));
    expect(request.request.responseType).toBe('blob');
    expect(request.request.headers.get('Authorization')).toBe('Bearer tok');
    request.flush(new Blob(['Student\r\nMona\r\n'], { type: 'text/csv' }));
    fixture.detectChanges();

    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:quiz');
  });
});
