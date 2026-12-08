import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Grading } from './grading';

function signIn(role: 'instructor' | 'trainee') {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem(
    'classflow_user',
    JSON.stringify({ id: 'u', name: 'Sam', email: 'sam@example.com', role }),
  );
}

const myAssignments = {
  count: 1,
  assignments: [
    {
      _id: 'a1',
      title: 'Build a REST API',
      slug: 'build-a-rest-api-abc123',
      published: true,
      submissions: 1,
      graded: 0,
    },
  ],
};

const oneSubmission = {
  count: 1,
  submissions: [
    {
      _id: 's1',
      text: 'My API',
      link: 'https://example.com/work',
      createdAt: '2026-12-07T10:00:00.000Z',
      grade: null,
      feedback: '',
      gradedAt: null,
      user: { _id: 't1', name: 'Sam Trainee' },
    },
  ],
};

function typeInto(element: HTMLInputElement, value: string) {
  element.value = value;
  element.dispatchEvent(new Event('input'));
}

describe('Grading', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Grading],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('tells trainees this page is for instructors and makes no request', () => {
    signIn('trainee');
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Grading is for instructors');
    http.expectNone((r) => r.url.includes('/assignments'));
  });

  it('asks logged-out visitors to log in', () => {
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Log in');
    http.expectNone((r) => r.url.includes('/assignments'));
  });

  it('loads the first assignment and its submissions with the work shown', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments/my/assignments')).flush(myAssignments);
    http.expectOne((r) => r.url.endsWith('/assignments/a1/submissions')).flush(oneSubmission);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Sam Trainee');
    expect(element.textContent).toContain('My API');
    expect(element.querySelector('a[href="https://example.com/work"]')).toBeTruthy();
    const gradeInput = element.querySelector('.grade-input') as HTMLInputElement;
    expect(gradeInput.value).toBe('');
    expect(element.textContent).toContain('Save grade');
  });

  it('saves a grade and feedback through the grading endpoint', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments/my/assignments')).flush(myAssignments);
    http.expectOne((r) => r.url.endsWith('/assignments/a1/submissions')).flush(oneSubmission);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    typeInto(element.querySelector('.grade-input') as HTMLInputElement, '88');
    typeInto(element.querySelector('.feedback-input') as HTMLInputElement, 'Clear routes');
    fixture.detectChanges();

    const saveButton = Array.from(element.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (button) => button.textContent?.includes('Save grade'),
    );
    saveButton!.click();
    fixture.detectChanges();

    const put = http.expectOne((r) => r.url.endsWith('/assignments/submissions/s1/grade') && r.method === 'PUT');
    expect(put.request.body).toEqual({ grade: 88, feedback: 'Clear routes' });
    put.flush({
      ...oneSubmission.submissions[0],
      grade: 88,
      feedback: 'Clear routes',
      gradedAt: '2026-12-08T09:00:00.000Z',
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('Saved');
    expect(element.textContent).toContain('Update grade');
  });

  it('refuses a grade outside 0-100 without calling the API', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/assignments/my/assignments')).flush(myAssignments);
    http.expectOne((r) => r.url.endsWith('/assignments/a1/submissions')).flush(oneSubmission);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    typeInto(element.querySelector('.grade-input') as HTMLInputElement, '120');
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.includes('Save grade'))!
      .click();
    fixture.detectChanges();

    expect(element.textContent).toContain('Enter a grade from 0 to 100');
    http.expectNone((r) => r.url.includes('/grade'));
  });

  it('shows an error state when the assignments request fails', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(Grading);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/assignments/my/assignments'))
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Could not load your assignments');
  });
});
