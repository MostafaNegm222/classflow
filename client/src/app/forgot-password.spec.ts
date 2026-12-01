import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('keeps the button disabled until the email is valid', async () => {
    const f = TestBed.createComponent(ForgotPassword);
    await f.whenStable();
    const btn = f.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('posts the email and shows a neutral confirmation', async () => {
    const f = TestBed.createComponent(ForgotPassword);
    await f.whenStable();
    f.componentInstance['form'].setValue({ email: 'a@b.com' });
    f.componentInstance['submit']();
    const req = http.expectOne((r) => r.url.endsWith('/auth/forgot-password'));
    expect(req.request.body).toEqual({ email: 'a@b.com' });
    req.flush({ message: 'ok' });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('If that email has an account');
  });
});
