import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Login } from './login';

describe('Login', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('renders the login form', async () => {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('form')).toBeTruthy();
    expect(el.querySelector('input[type="email"]')).toBeTruthy();
    expect(el.querySelector('input[type="password"]')).toBeTruthy();
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Log in');
  });

  it('keeps the submit button disabled while the form is invalid', async () => {
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('explains an unconfirmed email and can ask for a new link', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fixture.componentInstance['form'].setValue({ email: 'a@b.co', password: 'secret1' });
    fixture.componentInstance['submit']();
    http.expectOne((r) => r.url.endsWith('/auth/login')).flush(
      { message: 'Please confirm your email first. We sent you a link.', code: 'EMAIL_NOT_VERIFIED' },
      { status: 403, statusText: 'Forbidden' },
    );
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Please confirm your email first');
    const resend = el.querySelector('.resend') as HTMLButtonElement;
    expect(resend).toBeTruthy();
    resend.click();
    const req = http.expectOne((r) => r.url.endsWith('/auth/resend-link'));
    expect(req.request.body).toEqual({ email: 'a@b.co' });
    req.flush({ message: 'ok' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Link sent');
    http.verify();
  });

  it('shows no resend button for a plain wrong password', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    fixture.componentInstance['form'].setValue({ email: 'a@b.co', password: 'secret1' });
    fixture.componentInstance['submit']();
    http.expectOne((r) => r.url.endsWith('/auth/login')).flush({ message: 'Wrong email or password' }, { status: 401, statusText: 'x' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.resend')).toBeNull();
    http.verify();
  });
});
