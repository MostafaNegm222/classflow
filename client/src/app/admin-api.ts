import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthService } from './auth';
import { QuestionType } from './api';

export type AdminRole = 'trainee' | 'instructor';

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'trainee' | 'instructor' | 'admin';
  emailVerified: boolean;
  createdAt: string;
}

export interface AdminUserDetail {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
  profile: { headline: string; bio: string; expertise: string[] } | null;
  // Only present after an email change: whether the new address got a verification link.
  verificationSent?: boolean;
}

export interface AdminQuizRow {
  id: string;
  title: string;
  slug: string;
  published: boolean;
  questionCount: number;
  owner: { name: string; email: string } | null;
}

export interface AdminQuestion {
  type?: QuestionType;
  text: string;
  options: string[];
  correctIndex?: number;
  correctIndexes?: number[];
  acceptedAnswers?: string[];
  explanation?: string;
}

export interface AdminQuiz {
  _id: string;
  title: string;
  description: string;
  published: boolean;
  questions: AdminQuestion[];
}

// Every call here needs an admin token; the server checks the role on each one.
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/admin`;

  private get opts() {
    return { headers: { Authorization: `Bearer ${this.auth.token() ?? ''}` } };
  }

  users(role: AdminRole): Observable<{ count: number; users: AdminUser[] }> {
    return this.http.get<{ count: number; users: AdminUser[] }>(`${this.base}/users?role=${role}`, this.opts);
  }
  user(id: string): Observable<AdminUserDetail> {
    return this.http.get<AdminUserDetail>(`${this.base}/users/${id}`, this.opts);
  }
  updateUser(id: string, data: Record<string, unknown>): Observable<AdminUserDetail> {
    return this.http.patch<AdminUserDetail>(`${this.base}/users/${id}`, data, this.opts);
  }
  setRole(id: string, role: AdminRole): Observable<{ id: string; email: string; role: AdminRole; changed: boolean }> {
    return this.http.put<{ id: string; email: string; role: AdminRole; changed: boolean }>(
      `${this.base}/users/${id}/role`,
      { role },
      this.opts,
    );
  }
  verifyUser(id: string): Observable<unknown> {
    return this.http.post(`${this.base}/users/${id}/verify`, {}, this.opts);
  }
  sendReset(id: string): Observable<{ sent: boolean; email: string }> {
    return this.http.post<{ sent: boolean; email: string }>(`${this.base}/users/${id}/password-reset`, {}, this.opts);
  }
  deleteUser(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/users/${id}`, this.opts);
  }

  quizzes(): Observable<{ count: number; quizzes: AdminQuizRow[] }> {
    return this.http.get<{ count: number; quizzes: AdminQuizRow[] }>(`${this.base}/quizzes`, this.opts);
  }
  quiz(id: string): Observable<AdminQuiz> {
    return this.http.get<AdminQuiz>(`${this.base}/quizzes/${id}`, this.opts);
  }
  updateQuiz(id: string, data: Record<string, unknown>): Observable<AdminQuiz> {
    return this.http.patch<AdminQuiz>(`${this.base}/quizzes/${id}`, data, this.opts);
  }
  deleteQuiz(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/quizzes/${id}`, this.opts);
  }
  addQuestion(id: string, q: AdminQuestion): Observable<AdminQuiz> {
    return this.http.post<AdminQuiz>(`${this.base}/quizzes/${id}/questions`, q, this.opts);
  }
  updateQuestion(id: string, index: number, q: AdminQuestion): Observable<AdminQuiz> {
    return this.http.put<AdminQuiz>(`${this.base}/quizzes/${id}/questions/${index}`, q, this.opts);
  }
  removeQuestion(id: string, index: number): Observable<AdminQuiz> {
    return this.http.delete<AdminQuiz>(`${this.base}/quizzes/${id}/questions/${index}`, this.opts);
  }
}
