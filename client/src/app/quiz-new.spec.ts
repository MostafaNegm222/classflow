import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuizNew } from './quiz-new';

@Component({ template: '' })
class StubPage {}

const instructor = { id: 'u1', name: 'Demo Instructor', email: 'd@e.com', role: 'instructor' };
const trainee = { id: 'u2', name: 'Demo Trainee', email: 't@e.com', role: 'trainee' };

function seedUser(user: object): void {
  localStorage.setItem('classflow_token', 'tok123');
  localStorage.setItem('classflow_user', JSON.stringify(user));
}

describe('QuizNew', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [QuizNew],
      providers: [
        provideRouter([{ path: 'quizzes/:slug', component: StubPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('asks logged-out visitors to log in', async () => {
    const fixture = TestBed.createComponent(QuizNew);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Log in');
    expect(fixture.nativeElement.querySelector('.form')).toBeNull();
  });

  it('blocks trainee accounts', async () => {
    seedUser(trainee);
    const fixture = TestBed.createComponent(QuizNew);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Only instructor accounts can create quizzes.');
  });

  it('keeps Create disabled until the form is complete, then posts the payload', async () => {
    seedUser(instructor);
    const fixture = TestBed.createComponent(QuizNew);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    const createButton = () => el.querySelector('.btn.primary') as HTMLButtonElement;
    expect(createButton().disabled).toBe(true);

    component['title'].set('My Quiz');
    component['setQuestionText'](0, 'What is 2+2?');
    component['setOption'](0, 0, '3');
    component['setOption'](0, 1, '4');
    component['setCorrect'](0, 1);
    fixture.detectChanges();
    expect(createButton().disabled).toBe(false);

    createButton().click();
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/quizzes'));
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok123');
    expect(req.request.body).toEqual({
      title: 'My Quiz',
      description: '',
      published: true,
      questions: [{ text: 'What is 2+2?', options: ['3', '4'], correctIndex: 1 }],
    });
    req.flush({ _id: 'q1', slug: 'my-quiz-abc123', title: 'My Quiz' });
  });

  it('points at the profile page when the API says a profile is needed', async () => {
    seedUser(instructor);
    const fixture = TestBed.createComponent(QuizNew);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;

    component['title'].set('My Quiz');
    component['setQuestionText'](0, 'Q?');
    component['setOption'](0, 0, 'a');
    component['setOption'](0, 1, 'b');
    fixture.detectChanges();

    (el.querySelector('.btn.primary') as HTMLButtonElement).click();
    http
      .expectOne((r) => r.url.endsWith('/quizzes'))
      .flush(
        { message: 'Create your instructor profile before managing quizzes' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.textContent).toContain('Create your instructor profile first');
  });
});
