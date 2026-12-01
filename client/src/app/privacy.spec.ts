import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Privacy } from './privacy';

describe('Privacy', () => {
  it('states what is stored and what is not done', () => {
    TestBed.configureTestingModule({ imports: [Privacy], providers: [provideRouter([])] });
    const f = TestBed.createComponent(Privacy);
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Privacy policy');
    expect(text).toContain('bcrypt');
    expect(text).toContain('We do not sell your data');
  });
});
