import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'instructor' | 'trainee';
  slug?: string;
  emailVerified?: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

const TOKEN_KEY = 'classflow_token';
const USER_KEY = 'classflow_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/auth`;

  readonly user = signal<AuthUser | null>(this.loadUser());
  readonly loggedIn = computed(() => this.user() !== null);

  signup(payload: { name: string; email: string; password: string; role: string }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/signup`, payload)
      .pipe(tap((res) => this.saveSession(res)));
  }

  login(payload: { email: string; password: string }): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, payload)
      .pipe(tap((res) => this.saveSession(res)));
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/reset-password`, { token, password });
  }

  verifyEmail(token: string): Observable<{ user: AuthUser }> {
    return this.http.post<{ user: AuthUser }>(`${this.apiUrl}/verify-email`, { token }).pipe(
      tap((res) => {
        // Keep the stored session in sync once the email is confirmed.
        const current = this.user();
        if (current && current.id === res.user.id) {
          localStorage.setItem(USER_KEY, JSON.stringify(res.user));
          this.user.set(res.user);
        }
      }),
    );
  }

  resendVerification(): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${this.apiUrl}/resend-verification`,
      {},
      { headers: { Authorization: `Bearer ${this.token() ?? ''}` } },
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.user.set(null);
  }

  token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  private saveSession(res: AuthResponse): void {
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.user.set(res.user);
  }

  private loadUser(): AuthUser | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw || !localStorage.getItem(TOKEN_KEY)) return null;
    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }
}

// Pull a human-readable message out of the API's error responses.
export function authErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { message?: string; error?: string } | string | null;
    if (body && typeof body === 'object' && body.message) return body.message;
    if (body && typeof body === 'object' && body.error) return body.error;
  }
  return fallback;
}
