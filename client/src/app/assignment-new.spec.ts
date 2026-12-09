import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { AssignmentNew } from './assignment-new';

function signIn(role: 'instructor' | 'trainee') {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem(
    'classflow_user',
    JSON.stringify({ id: 'u', name: 'Sam', email: 'sam@example.com', role }),
  );
}

function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  element.value = value;
  element.dispatchEvent(new Event('input'));
}

describe('AssignmentNew', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AssignmentNew],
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
    const fixture = TestBed.createComponent(AssignmentNew);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Only instructors can create assignments');
    http.expectNone((r) => r.url.endsWith('/assignments'));
  });

  it('asks logged-out visitors to log in', () => {
    const fixture = TestBed.createComponent(AssignmentNew);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Log in');
    http.expectNone((r) => r.url.endsWith('/assignments'));
  });

  it('creates a published assignment and goes to the grading screen', () => {
    signIn('instructor');
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AssignmentNew);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    typeInto(element.querySelector('input[type="text"]') as HTMLInputElement, '  Build a REST API  ');
    typeInto(element.querySelector('textarea') as HTMLTextAreaElement, 'CRUD endpoints for one resource');
    const publish = element.querySelector('.check input') as HTMLInputElement;
    publish.click();
    fixture.detectChanges();

    (element.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const post = http.expectOne((r) => r.url.endsWith('/assignments') && r.method === 'POST');
    expect(post.request.body).toEqual({
      title: 'Build a REST API',
      brief: 'CRUD endpoints for one resource',
      dueDate: null,
      published: true,
    });
    post.flush({ _id: 'a1', title: 'Build a REST API' });
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/grading']);
  });

  it('refuses an assignment without a title and makes no request', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(AssignmentNew);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.textContent).toContain('Give the assignment a title');
    http.expectNone((r) => r.url.endsWith('/assignments'));
  });

  it('shows an error when the server rejects the assignment', () => {
    signIn('instructor');
    const fixture = TestBed.createComponent(AssignmentNew);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    typeInto(element.querySelector('input[type="text"]') as HTMLInputElement, 'Build a REST API');
    fixture.detectChanges();
    (element.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    http
      .expectOne((r) => r.url.endsWith('/assignments') && r.method === 'POST')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Could not create the assignment');
  });
});
