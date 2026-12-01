import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthResponse, SignupResult, AuthService } from './auth';

const demoResponse: AuthResponse = {
  token: 'tok123',
  user: { id: 'u1', name: 'Demo User', email: 'demo@example.com', role: 'trainee' },
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('starts logged out when storage is empty', () => {
    expect(service.user()).toBeNull();
    expect(service.loggedIn()).toBe(false);
    expect(service.token()).toBeNull();
  });

  it('signup posts to the API and does NOT start a session until the email is confirmed', () => {
    let result: SignupResult | undefined;
    service
      .signup({ name: 'Demo User', email: 'demo@example.com', password: 'secret1', role: 'trainee' })
      .subscribe((res) => (result = res));

    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/auth/signup'));
    expect(req.request.body).toEqual({
      name: 'Demo User',
      email: 'demo@example.com',
      password: 'secret1',
      role: 'trainee',
    });
    req.flush({ needsVerification: true, email: 'demo@example.com', message: 'Check your email' });

    expect(result?.needsVerification).toBe(true);
    expect(service.loggedIn()).toBe(false);
    expect(localStorage.getItem('classflow_token')).toBeNull();
  });

  it('resendLink posts the email to the public endpoint', () => {
    service.resendLink('demo@example.com').subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/auth/resend-link'));
    expect(req.request.body).toEqual({ email: 'demo@example.com' });
    req.flush({ message: 'ok' });
  });

  it('login posts to the API and stores the session', () => {
    let result: AuthResponse | undefined;
    service.login({ email: 'demo@example.com', password: 'secret1' }).subscribe((res) => (result = res));

    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/auth/login'));
    expect(req.request.body).toEqual({ email: 'demo@example.com', password: 'secret1' });
    req.flush(demoResponse);

    expect(result?.user.email).toBe('demo@example.com');
    expect(service.loggedIn()).toBe(true);
  });

  it('logout clears the stored session', () => {
    service.login({ email: 'demo@example.com', password: 'secret1' }).subscribe();
    http.expectOne((r) => r.url.endsWith('/auth/login')).flush(demoResponse);
    expect(service.loggedIn()).toBe(true);

    service.logout();

    expect(service.user()).toBeNull();
    expect(service.loggedIn()).toBe(false);
    expect(service.token()).toBeNull();
    expect(localStorage.getItem('classflow_user')).toBeNull();
  });

  it('restores a saved session from storage', () => {
    localStorage.setItem('classflow_token', 'tok123');
    localStorage.setItem('classflow_user', JSON.stringify(demoResponse.user));

    const fresh = TestBed.runInInjectionContext(() => new AuthService());

    expect(fresh.user()?.name).toBe('Demo User');
    expect(fresh.loggedIn()).toBe(true);
    expect(fresh.token()).toBe('tok123');
  });

  it('ignores corrupt stored user data', () => {
    localStorage.setItem('classflow_token', 'tok123');
    localStorage.setItem('classflow_user', '{not json');

    const fresh = TestBed.runInInjectionContext(() => new AuthService());

    expect(fresh.user()).toBeNull();
  });
});
