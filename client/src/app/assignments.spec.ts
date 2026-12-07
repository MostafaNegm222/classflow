import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Assignments } from './assignments';

function signIn() {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem(
    'classflow_user',
    JSON.stringify({ id: 'u', name: 'Sam', email: 'sam@example.com', role: 'trainee' }),
  );
}

const published = {
  count: 1,
  assignments: [
    {
      _id: 'a1',
      title: 'Build a REST API',
      brief: 'CRUD endpoints for one resource',
      slug: 'build-a-rest-api-abc123',
      dueDate: '2026-12-20T00:00:00.000Z',
    },
  ],
};

describe('Assignments', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Assignments],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('lists published assignments and asks logged-out visitors to log in', () => {
    const fixture = TestBed.createComponent(Assignments);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments') && r.method === 'GET').flush(published);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Build a REST API');
    expect(text).toContain('CRUD endpoints for one resource');
    expect(text).toContain('2026-12-20');
    expect(text).toContain('Log in');
    // No token, so no request for the visitor's own submissions.
    http.expectNone((r) => r.url.includes('/assignments/my/submissions'));
  });

  it('shows the grade and feedback on a submission that has been graded', () => {
    signIn();
    const fixture = TestBed.createComponent(Assignments);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments')).flush(published);
    http.expectOne((r) => r.url.includes('/assignments/my/submissions')).flush({
      count: 1,
      submissions: [
        {
          _id: 's1',
          text: 'My API',
          link: '',
          createdAt: '2026-12-06T10:00:00.000Z',
          grade: 92,
          feedback: 'Clear routes',
          gradedAt: '2026-12-07T09:00:00.000Z',
          assignment: { _id: 'a1', title: 'Build a REST API', slug: 'build-a-rest-api-abc123' },
        },
      ],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Submitted 2026-12-06');
    expect(text).toContain('92%');
    expect(text).toContain('Clear routes');
    expect(text).toContain('Edit your submission');
  });

  it('submits the work and then reloads the submission as awaiting grading', () => {
    signIn();
    const fixture = TestBed.createComponent(Assignments);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments')).flush(published);
    http.expectOne((r) => r.url.includes('/assignments/my/submissions')).flush({
      count: 0,
      submissions: [],
    });
    fixture.detectChanges();

    const openButton = fixture.nativeElement.querySelector('button.btn');
    openButton.click();
    fixture.detectChanges();

    const textarea = fixture.nativeElement.querySelector('textarea');
    textarea.value = 'Here is my API';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Submit work'));
    expect(submitButton).toBeTruthy();
    submitButton!.click();
    fixture.detectChanges();

    const post = http.expectOne(
      (r) => r.url.endsWith('/assignments/a1/submit') && r.method === 'POST',
    );
    expect(post.request.body).toEqual({ text: 'Here is my API', link: '' });
    post.flush({ submissionId: 's1', resubmitted: false });

    http.expectOne((r) => r.url.includes('/assignments/my/submissions')).flush({
      count: 1,
      submissions: [
        {
          _id: 's1',
          text: 'Here is my API',
          link: '',
          createdAt: '2026-12-07T10:00:00.000Z',
          grade: null,
          feedback: '',
          gradedAt: null,
          assignment: 'a1',
        },
      ],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Submitted 2026-12-07');
    expect(text).toContain('Awaiting grading');
  });

  it('refuses to submit an empty panel', () => {
    signIn();
    const fixture = TestBed.createComponent(Assignments);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments')).flush(published);
    http.expectOne((r) => r.url.includes('/assignments/my/submissions')).flush({
      count: 0,
      submissions: [],
    });
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button.btn').click();
    fixture.detectChanges();
    const submitButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Submit work'));
    submitButton!.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Add some text or a link');
    http.expectNone((r) => r.url.includes('/submit'));
  });

  it('shows an error state when the assignments request fails', () => {
    const fixture = TestBed.createComponent(Assignments);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/assignments'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Could not load the assignments');
  });
});
