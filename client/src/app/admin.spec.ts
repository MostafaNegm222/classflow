import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Admin, formToQuestion, questionToForm } from './admin';

function login(role: string): void {
  localStorage.setItem('classflow_token', 'tok');
  localStorage.setItem('classflow_user', JSON.stringify({ id: 'a1', name: 'Boss', email: 'b@e.com', role }));
}

const student = { _id: 'u1', name: 'Sara', email: 'sara@e.com', role: 'trainee', emailVerified: false, createdAt: '2026-12-01' };

describe('Admin page', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Admin],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function start(role = 'admin') {
    login(role);
    const fixture = TestBed.createComponent(Admin);
    fixture.detectChanges();
    return fixture;
  }

  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  const button = (f: { nativeElement: HTMLElement }, text: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;

  it('shows a notice to non-admins and makes no request', () => {
    for (const role of ['trainee', 'instructor']) {
      localStorage.clear();
      const f = start(role);
      expect(el(f).textContent).toContain('administrators only');
      expect(el(f).querySelector('.tabs')).toBeNull();
    }
  });

  it('lists students first, sending the admin token and the role filter', () => {
    const f = start();
    const req = http.expectOne((r) => r.url.endsWith('/admin/users?role=trainee'));
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush({ count: 1, users: [student] });
    f.detectChanges();
    expect(el(f).textContent).toContain('Sara');
    expect(el(f).textContent).toContain('not verified');
  });

  it('the Instructors tab asks for instructors only', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    button(f, 'Instructors').click();
    http.expectOne((r) => r.url.endsWith('role=instructor')).flush({ count: 0, users: [] });
  });

  it('verifies a user and reloads the list', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Verify').click();
    http.expectOne((r) => r.url.endsWith('/admin/users/u1/verify') && r.method === 'POST').flush({});
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [{ ...student, emailVerified: true }] });
    f.detectChanges();
    expect(el(f).textContent).toContain('is now verified');
  });

  it('moves a student to instructor and reloads the list', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Make instructor').click();
    const req = http.expectOne((r) => r.url.endsWith('/admin/users/u1/role') && r.method === 'PUT');
    expect(req.request.body).toEqual({ role: 'instructor' });
    req.flush({ id: 'u1', email: 'sara@e.com', role: 'instructor', changed: true });
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    expect(el(f).textContent).toContain('sara@e.com is now an instructor');
  });

  it('offers the reverse move for an instructor', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    button(f, 'Instructors').click();
    http.expectOne((r) => r.url.endsWith('role=instructor')).flush({
      count: 1,
      users: [{ ...student, role: 'instructor' }],
    });
    f.detectChanges();
    button(f, 'Make student').click();
    const req = http.expectOne((r) => r.url.endsWith('/admin/users/u1/role') && r.method === 'PUT');
    expect(req.request.body).toEqual({ role: 'trainee' });
    req.flush({ id: 'u1', email: 'sara@e.com', role: 'trainee', changed: true });
    http.expectOne((r) => r.url.endsWith('role=instructor')).flush({ count: 0, users: [] });
    f.detectChanges();
    expect(el(f).textContent).toContain('is now a student');
  });

  it('does not delete until the admin confirms, and Cancel sends nothing', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Delete').click();
    f.detectChanges();
    expect(el(f).textContent).toContain('This cannot be undone');
    button(f, 'Cancel').click();
    f.detectChanges();
    expect(el(f).querySelector('.confirm')).toBeNull();
    button(f, 'Delete').click();
    f.detectChanges();
    button(f, 'Yes, delete').click();
    http.expectOne((r) => r.url.endsWith('/admin/users/u1') && r.method === 'DELETE').flush({ deleted: true });
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
  });

  it('sends a password reset email instead of showing a password', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Send password reset').click();
    http.expectOne((r) => r.url.endsWith('/admin/users/u1/password-reset') && r.method === 'POST').flush({ sent: true, email: 'sara@e.com' });
    f.detectChanges();
    expect(el(f).textContent).toContain('reset email was sent to sara@e.com');
  });

  it('edits a profile and saves only name and email for a student', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Edit').click();
    http.expectOne((r) => r.url.endsWith('/admin/users/u1') && r.method === 'GET').flush({
      id: 'u1', name: 'Sara', email: 'sara@e.com', role: 'trainee', emailVerified: false, profile: null,
    });
    f.detectChanges();
    const name = el(f).querySelector('input[name=name]') as HTMLInputElement;
    name.value = 'Sara Ali';
    name.dispatchEvent(new Event('input'));
    f.detectChanges();
    button(f, 'Save').click();
    const save = http.expectOne((r) => r.url.endsWith('/admin/users/u1') && r.method === 'PATCH');
    expect(save.request.body).toEqual({ name: 'Sara Ali', email: 'sara@e.com' });
    save.flush({});
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
  });

  it('tells the admin when a changed email needs verification', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 1, users: [student] });
    f.detectChanges();
    button(f, 'Edit').click();
    http.expectOne((r) => r.url.endsWith('/admin/users/u1') && r.method === 'GET').flush({
      id: 'u1', name: 'Sara', email: 'sara@e.com', role: 'trainee', emailVerified: true, profile: null,
    });
    f.detectChanges();
    button(f, 'Save').click();
    http.expectOne((r) => r.method === 'PATCH').flush({ id: 'u1', verificationSent: true });
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    expect(el(f).textContent).toContain('not verified yet; a verification link was sent');
  });

  it('shows the server error message', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ message: 'nope' }, { status: 500, statusText: 'x' });
    f.detectChanges();
    expect(el(f).querySelector('.err')?.textContent).toContain('nope');
  });

  it('manages a quiz: removing a question asks first, then calls the server', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    button(f, 'Quizzes').click();
    http.expectOne((r) => r.url.endsWith('/admin/quizzes')).flush({
      count: 1,
      quizzes: [{ id: 'q1', title: 'Intro', slug: 'intro', published: true, questionCount: 2, owner: { name: 'Sam', email: 's@e.com' } }],
    });
    f.detectChanges();
    expect(el(f).textContent).toContain('Sam');
    button(f, 'Manage').click();
    http.expectOne((r) => r.url.endsWith('/admin/quizzes/q1') && r.method === 'GET').flush({
      _id: 'q1', title: 'Intro', description: '', published: true,
      questions: [
        { type: 'single', text: 'First?', options: ['a', 'b'], correctIndex: 0 },
        { type: 'short', text: 'Second?', options: [], acceptedAnswers: ['x'] },
      ],
    });
    f.detectChanges();
    expect(el(f).textContent).toContain('First?');
    button(f, 'Remove').click();
    f.detectChanges();
    expect(el(f).textContent).toContain('Delete question 1');
    button(f, 'Yes, delete').click();
    http.expectOne((r) => r.url.endsWith('/admin/quizzes/q1/questions/0') && r.method === 'DELETE').flush({
      _id: 'q1', title: 'Intro', description: '', published: true,
      questions: [{ type: 'short', text: 'Second?', options: [], acceptedAnswers: ['x'] }],
    });
    f.detectChanges();
    expect(el(f).textContent).not.toContain('First?');
  });

  it('adds a question from the form with 0-based answers', () => {
    const f = start();
    http.expectOne((r) => r.url.endsWith('role=trainee')).flush({ count: 0, users: [] });
    f.detectChanges();
    button(f, 'Quizzes').click();
    http.expectOne((r) => r.url.endsWith('/admin/quizzes')).flush({
      count: 1, quizzes: [{ id: 'q1', title: 'Intro', slug: 'i', published: false, questionCount: 0, owner: null }],
    });
    f.detectChanges();
    button(f, 'Manage').click();
    http.expectOne((r) => r.url.endsWith('/admin/quizzes/q1')).flush({ _id: 'q1', title: 'Intro', description: '', published: false, questions: [] });
    f.detectChanges();
    button(f, 'Add a question').click();
    f.detectChanges();
    const set = (name: string, value: string) => {
      const input = el(f).querySelector(`[name=${name}]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      f.detectChanges();
    };
    set('text', 'Capital of France?');
    set('options', 'Paris\nRome');
    set('correct', '1');
    button(f, 'Save question').click();
    const req = http.expectOne((r) => r.url.endsWith('/admin/quizzes/q1/questions') && r.method === 'POST');
    expect(req.request.body).toMatchObject({ type: 'single', text: 'Capital of France?', options: ['Paris', 'Rome'], correctIndex: 0 });
    req.flush({ _id: 'q1', title: 'Intro', description: '', published: false, questions: [] });
  });
});

describe('question form conversion', () => {
  it('turns 1-based text answers into 0-based indexes', () => {
    const base = { index: null, text: ' Q ', optionsText: 'a\n\nb\nc', acceptedText: '', explanation: '' };
    expect(formToQuestion({ ...base, type: 'single', correct: '3' })).toMatchObject({ options: ['a', 'b', 'c'], correctIndex: 2 });
    expect(formToQuestion({ ...base, type: 'multiple', correct: '1, 3' })).toMatchObject({ correctIndexes: [0, 2] });
    expect(formToQuestion({ ...base, type: 'truefalse', correct: '2' })).toMatchObject({ options: ['True', 'False'], correctIndex: 1 });
    expect(formToQuestion({ ...base, type: 'short', correct: '', acceptedText: 'x\n y ' })).toMatchObject({ options: [], acceptedAnswers: ['x', 'y'] });
  });

  it('round-trips an existing question into the form', () => {
    const q = { type: 'multiple' as const, text: 'Q', options: ['a', 'b', 'c'], correctIndexes: [0, 2] };
    const f = questionToForm(q, 4);
    expect(f).toMatchObject({ index: 4, correct: '1, 3', optionsText: 'a\nb\nc' });
    expect(formToQuestion(f)).toMatchObject({ correctIndexes: [0, 2] });
  });
});
