import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Signup } from './signup';

describe('Signup', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Signup],
      providers: [provideRouter([]), provideHttpClient()],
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
});
