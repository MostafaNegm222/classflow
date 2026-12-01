import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InstructorProfilePage } from './instructor-profile';

const demoProfile = {
  _id: 'inst1',
  headline: 'Frontend mentor',
  bio: 'Teaches the web.',
  expertise: ['HTML', 'CSS'],
  slug: 'demo-instructor',
  user: { name: 'Demo Instructor', slug: 'demo-instructor' },
};

describe('InstructorProfilePage', () => {
  let http: HttpTestingController;

  async function make() {
    const fixture = TestBed.createComponent(InstructorProfilePage);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/instructors/demo-instructor')).flush(demoProfile);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InstructorProfilePage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'demo-instructor' } } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('shows the instructor name, headline, bio and expertise', async () => {
    const fixture = await make();
    http
      .expectOne((r) => r.url.includes('/quizzes') && r.params.get('instructor') === 'inst1')
      .flush({ count: 0, quizzes: [] });
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Demo Instructor');
    expect(el.textContent).toContain('Frontend mentor');
    expect(el.textContent).toContain('Teaches the web.');
    expect(el.textContent).toContain('HTML');
    expect(el.textContent).toContain('No published quizzes yet.');
  });

  it('lists the instructor quizzes', async () => {
    const fixture = await make();
    http.expectOne((r) => r.url.includes('/quizzes')).flush({
      count: 1,
      quizzes: [
        { _id: 'q1', title: 'HTML Basics', description: '', slug: 'html-basics', questions: [{ text: 'q', options: ['a', 'b'] }] },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.card a')?.textContent).toContain('HTML Basics');
    expect(el.textContent).toContain('1 questions');
  });

  it('shows a not-found message for unknown instructors', async () => {
    const fixture = TestBed.createComponent(InstructorProfilePage);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url.endsWith('/instructors/demo-instructor'))
      .flush({ message: 'Instructor not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Instructor not found.');
  });

  describe('following', () => {
    beforeEach(() => {
      localStorage.setItem('classflow_token', 'tok');
      localStorage.setItem('classflow_user', JSON.stringify({ id: 'u2', name: 'Student', email: 's@e.com', role: 'trainee' }));
    });

    afterEach(() => localStorage.clear());

    it('shows the follow button and toggles it through the API', async () => {
      const fixture = TestBed.createComponent(InstructorProfilePage);
      fixture.detectChanges();
      http.expectOne((r) => r.url.endsWith('/instructors/demo-instructor') && r.method === 'GET').flush({
        ...demoProfile,
        avatarUrl: 'data:image/jpeg;base64,/9j/4AAQ',
      });
      http.expectOne((r) => r.url.endsWith('/instructors/demo-instructor/follow') && r.method === 'GET').flush({ following: false, followers: 4 });
      http.expectOne((r) => r.url.includes('/quizzes')).flush({ count: 0, quizzes: [] });
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('img.avatar')).not.toBeNull();
      const btn = el.querySelector('.follow-btn') as HTMLButtonElement;
      expect(btn.textContent?.trim()).toBe('Follow');
      expect(el.textContent).toContain('4 followers');

      btn.click();
      const post = http.expectOne((r) => r.url.endsWith('/follow') && r.method === 'POST');
      expect(post.request.headers.get('Authorization')).toBe('Bearer tok');
      post.flush({ following: true, followers: 5 });
      fixture.detectChanges();
      expect(btn.textContent?.trim()).toBe('Following');
      expect(el.textContent).toContain('notified when this instructor publishes');

      btn.click();
      http.expectOne((r) => r.url.endsWith('/follow') && r.method === 'DELETE').flush({ following: false, followers: 4 });
      fixture.detectChanges();
      expect(btn.textContent?.trim()).toBe('Follow');
    });

    it('does not offer following to instructor accounts', async () => {
      localStorage.setItem('classflow_user', JSON.stringify({ id: 'u1', name: 'Demo Instructor', email: 'd@e.com', role: 'instructor' }));
      const fixture = TestBed.createComponent(InstructorProfilePage);
      fixture.detectChanges();
      http.expectOne((r) => r.url.endsWith('/instructors/demo-instructor')).flush(demoProfile);
      http.expectOne((r) => r.url.includes('/quizzes')).flush({ count: 0, quizzes: [] });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.follow-btn')).toBeNull();
    });
  });
});
