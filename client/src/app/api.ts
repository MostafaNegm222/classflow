import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthService } from './auth';

export interface QuizQuestion {
  text: string;
  options: string[];
}

export interface Quiz {
  _id: string;
  title: string;
  description: string;
  slug: string;
  questions: QuizQuestion[];
  instructor?: { headline?: string; slug?: string };
}

export interface GradeResult {
  attemptId: string;
  total: number;
  correct: number;
  scorePercent: number;
  perQuestion: { question: number; correct: boolean }[];
}

interface QuizListResponse {
  count: number;
  quizzes: Quiz[];
}

// Development points at the local Express server; the production build
// swaps in environment.prod.ts with the deployed API URL.
const API_URL = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  getQuizzes(): Observable<QuizListResponse> {
    return this.http.get<QuizListResponse>(`${API_URL}/quizzes`);
  }

  getQuizBySlug(slug: string): Observable<Quiz> {
    return this.http.get<Quiz>(`${API_URL}/quizzes/${slug}`);
  }

  gradeQuiz(quizId: string, answers: number[]): Observable<GradeResult> {
    return this.http.post<GradeResult>(
      `${API_URL}/quizzes/${quizId}/grade`,
      { answers },
      { headers: { Authorization: `Bearer ${this.auth.token() ?? ''}` } },
    );
  }
}
