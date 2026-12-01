import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { VerifyEmail } from './verify-email';

function setup(token: string | null) {
  TestBed.configureTestingModule({
    imports: [VerifyEmail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (k: string) => (k === 'uid' ? 'u1' : token) } } } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('VerifyEmail', () => {
  beforeEach(() => localStorage.clear());

  it('confirms a good token', () => {
    const http = setup('tok');
    const f = TestBed.createComponent(VerifyEmail);
    f.detectChanges();
    const req = http.expectOne((r) => r.url.endsWith('/auth/verify-email'));
    expect(req.request.body).toEqual({ uid: 'u1', token: 'tok' });
    req.flush({ user: { id: '1', name: 'A', email: 'a@b.c', role: 'trainee', emailVerified: true } });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Your email is confirmed');
    http.verify();
  });

  it('shows the error for a bad token', () => {
    const http = setup('bad');
    const f = TestBed.createComponent(VerifyEmail);
    f.detectChanges();
    http.expectOne((r) => r.url.endsWith('/auth/verify-email')).flush(
      { message: 'Verification link is invalid or expired' },
      { status: 400, statusText: 'Bad Request' },
    );
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('invalid or expired');
    http.verify();
  });

  it('fails fast without a token and makes no request', () => {
    const http = setup(null);
    const f = TestBed.createComponent(VerifyEmail);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('missing its token');
    http.verify();
  });
});
