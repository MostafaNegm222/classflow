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
      questions: [{ type: 'single', text: 'What is 2+2?', options: ['3', '4'], correctIndex: 1 }],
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

  describe('question types', () => {
    async function make() {
      seedUser(instructor);
      const fixture = TestBed.createComponent(QuizNew);
      fixture.detectChanges();
      await fixture.whenStable();
      return fixture;
    }

    function submitPayload(fixture: ReturnType<typeof TestBed.createComponent<QuizNew>>) {
      fixture.detectChanges();
      const button = (fixture.nativeElement as HTMLElement).querySelector('.btn.primary') as HTMLButtonElement;
      expect(button.disabled).toBe(false);
      button.click();
      const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/quizzes'));
      const body = req.request.body;
      req.flush({ _id: 'q1', slug: 'x-abc123', title: 'x' });
      return body;
    }

    it('sends a multiple choice question with every ticked answer', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['title'].set('T');
      c['setType'](0, 'multiple');
      c['setQuestionText'](0, 'Pick primes');
      c['setOption'](0, 0, '2');
      c['setOption'](0, 1, '4');
      c['addOption'](0);
      c['setOption'](0, 2, '5');
      c['toggleCorrect'](0, 0);
      c['toggleCorrect'](0, 2);
      expect(submitPayload(fixture).questions[0]).toEqual({
        type: 'multiple',
        text: 'Pick primes',
        options: ['2', '4', '5'],
        correctIndexes: [0, 2],
      });
    });

    it('remaps correct answers when a blank option is dropped', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['title'].set('T');
      c['setType'](0, 'multiple');
      c['setQuestionText'](0, 'Q');
      c['setOption'](0, 1, 'b');
      c['addOption'](0);
      c['setOption'](0, 2, 'c');
      c['toggleCorrect'](0, 1);
      c['toggleCorrect'](0, 2);
      expect(submitPayload(fixture).questions[0]).toMatchObject({ options: ['b', 'c'], correctIndexes: [0, 1] });
    });

    it('sends a true/false question with fixed options', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['title'].set('T');
      c['setType'](0, 'truefalse');
      c['setQuestionText'](0, 'The sky is green');
      c['setCorrect'](0, 1);
      expect(submitPayload(fixture).questions[0]).toEqual({
        type: 'truefalse',
        text: 'The sky is green',
        options: ['True', 'False'],
        correctIndex: 1,
      });
    });

    it('sends a short answer question with trimmed accepted answers and an explanation', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['title'].set('T');
      c['setType'](0, 'short');
      c['setQuestionText'](0, 'Name the runtime');
      c['setAccepted'](0, 0, ' Node.js ');
      c['addAccepted'](0);
      c['setAccepted'](0, 1, 'NodeJS');
      c['setExplanation'](0, 'It runs V8 outside the browser.');
      expect(submitPayload(fixture).questions[0]).toEqual({
        type: 'short',
        text: 'Name the runtime',
        options: [],
        acceptedAnswers: ['Node.js', 'NodeJS'],
        explanation: 'It runs V8 outside the browser.',
      });
    });

    it('stays invalid until a multiple choice question has a correct option', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['title'].set('T');
      c['setType'](0, 'multiple');
      c['setQuestionText'](0, 'Q');
      c['setOption'](0, 0, 'a');
      c['setOption'](0, 1, 'b');
      expect(c['valid']()).toBe(false);
      c['toggleCorrect'](0, 1);
      expect(c['valid']()).toBe(true);
    });

    it('reorders and duplicates questions', async () => {
      const fixture = await make();
      const c = fixture.componentInstance;
      c['setQuestionText'](0, 'first');
      c['addQuestion']();
      c['setQuestionText'](1, 'second');
      c['moveQuestion'](1, -1);
      expect(c['questions']().map((q) => q.text)).toEqual(['second', 'first']);
      c['duplicateQuestion'](0);
      expect(c['questions']().map((q) => q.text)).toEqual(['second', 'second', 'first']);
      c['moveQuestion'](0, -1);
      expect(c['questions']().map((q) => q.text)).toEqual(['second', 'second', 'first']);
    });

    it('renders the type picker and the multiple choice checkboxes', async () => {
      const fixture = await make();
      fixture.componentInstance['setType'](0, 'multiple');
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelectorAll('.type-select option').length).toBe(4);
      expect(el.querySelectorAll('.opt-row input[type="checkbox"]').length).toBe(2);
    });
  });
});
