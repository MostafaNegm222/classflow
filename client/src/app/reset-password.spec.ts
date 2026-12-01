import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ResetPassword } from './reset-password';

function setup(token: string | null) {
  TestBed.configureTestingModule({
    imports: [ResetPassword],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (k: string) => (k === 'uid' ? 'u1' : token) } } } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('ResetPassword', () => {
  beforeEach(() => localStorage.clear());

  it('explains a missing token', async () => {
    setup(null);
    const f = TestBed.createComponent(ResetPassword);
    await f.whenStable();
    expect(f.nativeElement.textContent).toContain('missing its token');
  });

  it('blocks submit while the confirmation does not match', async () => {
    setup('tok');
    const f = TestBed.createComponent(ResetPassword);
    f.componentInstance['form'].setValue({ password: 'secret1', confirm: 'secret2' });
    f.detectChanges();
    expect(f.componentInstance['mismatch']()).toBe(true);
    expect((f.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('posts token + password, then clears any local session', async () => {
    const http = setup('tok');
    localStorage.setItem('classflow_token', 'old');
    localStorage.setItem('classflow_user', '{"id":"1"}');
    const f = TestBed.createComponent(ResetPassword);
    f.detectChanges();
    f.componentInstance['form'].setValue({ password: 'secret1', confirm: 'secret1' });
    f.componentInstance['submit']();
    const req = http.expectOne((r) => r.url.endsWith('/auth/reset-password'));
    expect(req.request.body).toEqual({ uid: 'u1', token: 'tok', password: 'secret1' });
    req.flush({ message: 'done' });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('signed out everywhere');
    expect(localStorage.getItem('classflow_token')).toBeNull();
    http.verify();
  });

  it('shows the API error for an expired link', async () => {
    const http = setup('tok');
    const f = TestBed.createComponent(ResetPassword);
    f.detectChanges();
    f.componentInstance['form'].setValue({ password: 'secret1', confirm: 'secret1' });
    f.componentInstance['submit']();
    http.expectOne((r) => r.url.endsWith('/auth/reset-password')).flush(
      { message: 'Reset link is invalid or expired' },
      { status: 400, statusText: 'Bad Request' },
    );
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('invalid or expired');
    http.verify();
  });
});
