import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Notifications } from './notifications';
import { ApiService } from './api';

describe('Notifications', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Notifications],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('asks logged-out visitors to log in and makes no request', () => {
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Log in');
  });

  it('lists notifications with a link to the quiz and marks them read', async () => {
    localStorage.setItem('classflow_token', 'tok');
    localStorage.setItem('classflow_user', JSON.stringify({ id: 'u', name: 'S', email: 's@e.com', role: 'trainee' }));
    TestBed.inject(ApiService).unreadCount.set(2);
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/notifications') && r.method === 'GET').flush({
      count: 1,
      unread: 2,
      notifications: [
        { _id: 'n1', message: 'Sara published a new quiz: Intro', read: false, createdAt: '2026-12-01T10:00:00Z', quiz: { title: 'Intro', slug: 'intro-abc' } },
      ],
    });
    http.expectOne((r) => r.url.endsWith('/notifications/read-all') && r.method === 'POST').flush({ unread: 0 });
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a[href="/quizzes/intro-abc"]');
    expect(link?.textContent).toContain('Sara published a new quiz: Intro');
    expect(TestBed.inject(ApiService).unreadCount()).toBe(0);
  });

  it('shows an empty state', () => {
    localStorage.setItem('classflow_token', 'tok');
    localStorage.setItem('classflow_user', JSON.stringify({ id: 'u', name: 'S', email: 's@e.com', role: 'trainee' }));
    const fixture = TestBed.createComponent(Notifications);
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/notifications')).flush({ count: 0, unread: 0, notifications: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Follow an instructor');
  });
});
