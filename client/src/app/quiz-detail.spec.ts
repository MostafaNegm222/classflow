import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuizDetail } from './quiz-detail';

const demoQuiz = {
  _id: 'quiz1',
  title: 'Sample Quiz',
  description: 'Demo',
  slug: 'sample-quiz',
  questions: [
    { text: 'Q1 text', options: ['a', 'b'] },
    { text: 'Q2 text', options: ['c', 'd'] },
  ],
};

const demoUser = { id: 'u1', name: 'Demo User', email: 'demo@example.com', role: 'trainee' };

describe('QuizDetail', () => {
  let http: HttpTestingController;

  function seedLogin(): void {
    localStorage.setItem('classflow_token', 'tok123');
    localStorage.setItem('classflow_user', JSON.stringify(demoUser));
  }

  async function make() {
    const fixture = TestBed.createComponent(QuizDetail);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/sample-quiz')).flush(demoQuiz);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [QuizDetail],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'sample-quiz' } } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('loads and displays the quiz questions', async () => {
    const fixture = await make();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Sample Quiz');
    expect(el.querySelectorAll('.qcard').length).toBe(2);
    expect(el.textContent).toContain('Q1 text');
  });

  it('prompts logged-out visitors to log in instead of taking the quiz', async () => {
    const fixture = await make();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Log in');
    expect(el.querySelector('.btn.primary')).toBeNull();
  });

  it('lets a logged-in user answer and submit for instant grading', async () => {
    seedLogin();
    const fixture = await make();
    const el = fixture.nativeElement as HTMLElement;

    const takeButton = el.querySelector('.btn.primary') as HTMLButtonElement;
    expect(takeButton.textContent).toContain('Take this quiz');
    takeButton.click();
    fixture.detectChanges();

    const submit = () => el.querySelector('.take-bar .btn.primary') as HTMLButtonElement;
    expect(submit().disabled).toBe(true);

    const choices = [...el.querySelectorAll('.choice')] as HTMLButtonElement[];
    expect(choices.length).toBe(4);
    choices[0].click();
    fixture.detectChanges();
    expect(submit().disabled).toBe(true);
    choices[3].click();
    fixture.detectChanges();
    expect(submit().disabled).toBe(false);

    submit().click();
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/quizzes/quiz1/grade'));
    expect(req.request.body).toEqual({ answers: [0, 1] });
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok123');
    req.flush({
      attemptId: 'a1',
      total: 2,
      correct: 1,
      scorePercent: 50,
      perQuestion: [
        { question: 0, correct: true },
        { question: 1, correct: false },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.textContent).toContain('You scored');
    expect(el.textContent).toContain('1/2');
    expect(el.querySelectorAll('.qcard.correct').length).toBe(1);
    expect(el.querySelectorAll('.qcard.incorrect').length).toBe(1);
    expect(el.textContent).toContain('Retake quiz');
  });

  it('shows the API error when grading fails', async () => {
    seedLogin();
    const fixture = await make();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('.btn.primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    const choices = [...el.querySelectorAll('.choice')] as HTMLButtonElement[];
    choices[0].click();
    choices[2].click();
    fixture.detectChanges();
    (el.querySelector('.take-bar .btn.primary') as HTMLButtonElement).click();

    http
      .expectOne((r) => r.url.endsWith('/quizzes/quiz1/grade'))
      .flush({ message: 'Quiz not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Quiz not found');
  });

  it('lets a student answer multiple choice and short answer questions and shows the explanation', async () => {
    seedLogin();
    const fixture = TestBed.createComponent(QuizDetail);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/quizzes/sample-quiz')).flush({
      ...demoQuiz,
      questions: [
        { type: 'multiple', text: 'Pick primes', options: ['2', '4', '5'] },
        { type: 'short', text: 'Name the runtime', options: [] },
        { type: 'truefalse', text: 'Sky is green', options: ['True', 'False'] },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const c = fixture.componentInstance;

    c['start']();
    fixture.detectChanges();
    const boxes = el.querySelectorAll('button[role="checkbox"]');
    expect(boxes.length).toBe(3);
    (boxes[0] as HTMLButtonElement).click();
    (boxes[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(c['allAnswered']()).toBe(false);

    const input = el.querySelector('input.short-input') as HTMLInputElement;
    input.value = 'Node.js';
    input.dispatchEvent(new Event('input'));
    (el.querySelectorAll('button[role="radio"]')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(c['allAnswered']()).toBe(true);

    c['submit']();
    const req = http.expectOne((r) => r.url.endsWith('/quizzes/quiz1/grade'));
    expect(req.request.body).toEqual({ answers: [[0, 2], 'Node.js', 1] });
    req.flush({
      attemptId: 'a1',
      total: 3,
      correct: 3,
      scorePercent: 100,
      perQuestion: [
        { question: 0, correct: true },
        { question: 1, correct: true },
        { question: 2, correct: true, explanation: 'Grass is green, the sky is blue.' },
      ],
    });
    fixture.detectChanges();
    expect(el.textContent).toContain('Grass is green, the sky is blue.');
  });
});
