import { Component, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../environments/environment';
import { AuthService, authErrorMessage } from './auth';

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: { client_id: string; callback: (r: { credential: string }) => void }): void;
      renderButton(el: HTMLElement, options: Record<string, unknown>): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';

// "Continue with Google". Hidden until a Google client ID is configured.
// The server checks the ID token, so Google sign-ins arrive with a verified email.
@Component({
  selector: 'app-google-button',
  template: `
    @if (enabled) {
      <div class="or" aria-hidden="true"><span>or</span></div>
      <div #host class="g-host"></div>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    }
  `,
  styles: `
    .or {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 1rem 0;
      color: var(--muted);
      font-size: 0.8rem;
    }

    .or::before,
    .or::after {
      content: '';
      flex: 1;
      height: 1px;
      background: var(--surface-border);
    }

    .g-host {
      display: flex;
      justify-content: center;
      min-height: 2.5rem;
    }
  `,
})
export class GoogleButton implements OnInit {
  // The role picked on the signup form; it decides the role of a brand-new
  // Google account. An existing account keeps its own role.
  readonly role = input<'trainee' | 'instructor' | null>(null);

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');

  protected readonly enabled = Boolean(environment.googleClientId);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.enabled) return;
    this.loadScript().then(() => setTimeout(() => this.render(), 0));
  }

  private loadScript(): Promise<void> {
    if (window.google) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load Google sign-in'));
      document.head.appendChild(script);
    }).catch(() => { this.error.set('Google sign-in could not load. Use email and password instead.'); });
  }

  private render(): void {
    const el = this.host()?.nativeElement;
    if (!window.google || !el) return;
    window.google.accounts.id.initialize({
      client_id: environment.googleClientId,
      callback: (r) => this.signIn(r.credential),
    });
    window.google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'pill' });
  }

  protected signIn(credential: string): void {
    this.error.set(null);
    this.auth.googleLogin(credential, this.role() ?? undefined).subscribe({
      next: () => this.router.navigateByUrl('/'),
      error: (err) => this.error.set(authErrorMessage(err, 'Google sign-in failed. Please try again.')),
    });
  }
}
