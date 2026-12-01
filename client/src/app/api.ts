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

export interface InstructorProfile {
  _id: string;
  headline: string;
  bio: string;
  expertise: string[];
  slug: string;
  user?: { name?: string; slug?: string };
}

export interface NewQuizQuestion {
  text: string;
  options: string[];
  correctIndex: number;
}

export interface NewQuizPayload {
  title: string;
  description: string;
  questions: NewQuizQuestion[];
  published: boolean;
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

  private get authHeaders(): { Authorization: string } {
    return { Authorization: `Bearer ${this.auth.token() ?? ''}` };
  }

  getQuizzes(filter: { instructor?: string } = {}): Observable<QuizListResponse> {
    const params: Record<string, string> = {};
    if (filter.instructor) params['instructor'] = filter.instructor;
    return this.http.get<QuizListResponse>(`${API_URL}/quizzes`, { params });
  }

  getQuizBySlug(slug: string): Observable<Quiz> {
    return this.http.get<Quiz>(`${API_URL}/quizzes/${slug}`);
  }

  gradeQuiz(quizId: string, answers: number[]): Observable<GradeResult> {
    return this.http.post<GradeResult>(
      `${API_URL}/quizzes/${quizId}/grade`,
      { answers },
      { headers: this.authHeaders },
    );
  }

  createQuiz(payload: NewQuizPayload): Observable<Quiz> {
    return this.http.post<Quiz>(`${API_URL}/quizzes`, payload, { headers: this.authHeaders });
  }

  getInstructorBySlug(slug: string): Observable<InstructorProfile> {
    return this.http.get<InstructorProfile>(`${API_URL}/instructors/${slug}`);
  }

  getMyInstructorProfile(): Observable<InstructorProfile> {
    return this.http.get<InstructorProfile>(`${API_URL}/instructors/me`, {
      headers: this.authHeaders,
    });
  }

  upsertMyInstructorProfile(data: {
    headline: string;
    bio: string;
    expertise: string[];
  }): Observable<InstructorProfile> {
    return this.http.put<InstructorProfile>(`${API_URL}/instructors/me`, data, {
      headers: this.authHeaders,
    });
  }
}
