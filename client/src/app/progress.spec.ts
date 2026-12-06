import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Progress } from './progress';

function signIn() {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem(
    'classflow_user',
    JSON.stringify({ id: 'u', name: 'Sam', email: 'sam@example.com', role: 'trainee' }),
  );
}

describe('Progress', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Progress],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('asks logged-out visitors to log in and makes no request', () => {
    const fixture = TestBed.createComponent(Progress);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Log in');
    http.expectNone((r) => r.url.includes('/quizzes/my/progress'));
  });

  it('shows the totals and one row per quiz, linking quizzes that still exist', () => {
    signIn();
    const fixture = TestBed.createComponent(Progress);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/my/progress') && r.method === 'GET').flush({
      totalQuizzes: 2,
      totalAttempts: 4,
      averageBestScore: 75.5,
      quizzes: [
        { quizId: 'q1', title: 'HTML Basics', slug: 'html-basics', attempts: 3, bestScore: 100, lastScore: 67, lastAttemptAt: '2026-12-05T10:00:00.000Z' },
        { quizId: 'q2', title: 'Deleted quiz', slug: null, attempts: 1, bestScore: 51, lastScore: 51, lastAttemptAt: '2026-12-03T09:30:00.000Z' },
      ],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('quizzes attempted');
    expect(text).toContain('4');
    expect(text).toContain('75.5%');
    expect(fixture.nativeElement.querySelector('a[href="/quizzes/html-basics"]')?.textContent).toContain('HTML Basics');
    // A quiz deleted after the attempt is listed but is not a link.
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[1].textContent).toContain('Deleted quiz');
    expect(rows[1].querySelector('a')).toBeNull();
    expect(rows[1].textContent).toContain('2026-12-03');
  });

  it('shows an empty state for a trainee with no attempts', () => {
    signIn();
    const fixture = TestBed.createComponent(Progress);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/my/progress')).flush({
      totalQuizzes: 0,
      totalAttempts: 0,
      averageBestScore: 0,
      quizzes: [],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No attempts yet');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
  });

  it('shows an error state when the request fails', () => {
    signIn();
    const fixture = TestBed.createComponent(Progress);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/quizzes/my/progress'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Could not load your progress');
  });
});
