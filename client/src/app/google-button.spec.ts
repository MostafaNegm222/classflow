import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GoogleButton } from './google-button';

describe('GoogleButton', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GoogleButton],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('renders nothing while no Google client ID is configured', () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.g-host')).toBeNull();
  });

  it('sends the Google credential to the API and stores the session', () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.componentInstance['signIn']('google-id-token');
    const req = http.expectOne((r) => r.url.endsWith('/auth/google'));
    expect(req.request.body).toEqual({ idToken: 'google-id-token' });
    req.flush({ token: 'jwt1', user: { id: 'u', name: 'G', email: 'g@e.com', role: 'trainee', emailVerified: true } });
    expect(localStorage.getItem('classflow_token')).toBe('jwt1');
  });

  it('sends the role picked on the signup form with the credential', () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.componentRef.setInput('role', 'instructor');
    fixture.componentInstance['signIn']('google-id-token');
    const req = http.expectOne((r) => r.url.endsWith('/auth/google'));
    expect(req.request.body).toEqual({ idToken: 'google-id-token', role: 'instructor' });
    req.flush({ token: 'jwt2', user: { id: 'u', name: 'G', email: 'g@e.com', role: 'instructor', emailVerified: true } });
    expect(JSON.parse(localStorage.getItem('classflow_user') ?? '{}').role).toBe('instructor');
  });

  it('shows the server message when Google sign-in is refused', () => {
    const fixture = TestBed.createComponent(GoogleButton);
    fixture.componentInstance['signIn']('bad');
    http.expectOne((r) => r.url.endsWith('/auth/google')).flush({ message: 'Invalid token' }, { status: 401, statusText: 'x' });
    expect(fixture.componentInstance['error']()).toBe('Invalid token');
  });
});
