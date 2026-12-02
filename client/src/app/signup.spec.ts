import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Signup } from './signup';

describe('Signup', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Signup],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
  });

  it('renders the signup form with a role picker', async () => {
    const fixture = TestBed.createComponent(Signup);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('form')).toBeTruthy();
    expect(el.querySelector('input[type="text"]')).toBeTruthy();
    expect(el.querySelector('input[type="email"]')).toBeTruthy();
    expect(el.querySelector('input[type="password"]')).toBeTruthy();
    const roles = [...el.querySelectorAll('input[type="radio"]')].map(
      (r) => (r as HTMLInputElement).value,
    );
    expect(roles).toEqual(['trainee', 'instructor']);
  });

  it('defaults the role to trainee', () => {
    const fixture = TestBed.createComponent(Signup);
    expect(fixture.componentInstance['form'].controls.role.value).toBe('trainee');
  });

  it('shows a check-your-email message after signup and does not log in', () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Signup);
    fixture.detectChanges();
    fixture.componentInstance['form'].setValue({ name: 'A', email: 'a@b.co', password: 'secret1', role: 'trainee' });
    fixture.componentInstance['submit']();
    http.expectOne((r) => r.url.endsWith('/auth/signup')).flush({ needsVerification: true, email: 'a@b.co', message: 'm' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Check your email');
    expect(fixture.nativeElement.textContent).toContain('spam or junk folder');
    expect(fixture.nativeElement.textContent).toContain('a@b.co');
    expect(localStorage.getItem('classflow_token')).toBeNull();
    http.verify();
  });
});
