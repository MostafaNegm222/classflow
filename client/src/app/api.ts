import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthService } from './auth';

export type QuestionType = 'single' | 'multiple' | 'truefalse' | 'short';

// What a quiz taker may send for one question: an option index, a list of
// indexes (multiple choice) or text (short answer).
export type Answer = number | number[] | string;

export interface QuizQuestion {
  type?: QuestionType;
  text: string;
  options: string[];
}

export interface Quiz {
  _id: string;
  title: string;
  description: string;
  slug: string;
  questions: QuizQuestion[];
  instructor?: { headline?: string; slug?: string; avatarUrl?: string };
}

export interface QuizAttemptRow {
  _id: string;
  user?: { name?: string; slug?: string };
  correct: number;
  total: number;
  scorePercent: number;
  createdAt: string;
}

export interface QuizQuestionStat {
  index: number;
  text: string;
  type: QuestionType;
  answered: number;
  correct: number;
  percent: number;
}

export interface QuizAnalysis {
  quizId: string;
  title: string;
  attempts: number;
  questions: QuizQuestionStat[];
}

export interface QuizAttemptList {
  count: number;
  attempts: QuizAttemptRow[];
}

export interface GradeResult {
  attemptId: string;
  total: number;
  correct: number;
  scorePercent: number;
  perQuestion: { question: number; correct: boolean; explanation?: string }[];
}

export interface InstructorProfile {
  _id: string;
  headline: string;
  bio: string;
  expertise: string[];
  slug: string;
  avatarUrl?: string;
  user?: { name?: string; slug?: string };
}

export interface FollowStatus {
  following: boolean;
  followers: number;
}

export interface AppNotification {
  _id: string;
  message: string;
  read: boolean;
  createdAt: string;
  quiz?: { title: string; slug: string } | null;
}

export interface NotificationList {
  count: number;
  unread: number;
  notifications: AppNotification[];
}

export interface NewQuizQuestion {
  type: QuestionType;
  text: string;
  options: string[];
  correctIndex?: number;
  correctIndexes?: number[];
  acceptedAnswers?: string[];
  explanation?: string;
}

export interface ProgressRow {
  quizId: string;
  title: string;
  slug: string | null;
  attempts: number;
  bestScore: number;
  lastScore: number;
  lastAttemptAt: string;
}

export interface TraineeProgress {
  totalQuizzes: number;
  totalAttempts: number;
  averageBestScore: number;
  quizzes: ProgressRow[];
}

export interface Assignment {
  _id: string;
  title: string;
  brief: string;
  slug: string;
  dueDate?: string | null;
  published?: boolean;
  instructor?: { headline?: string; slug?: string };
}

// One trainee's own submission. assignment is populated on the list endpoint.
export interface MySubmission {
  _id: string;
  text: string;
  link: string;
  createdAt: string;
  grade: number | null;
  feedback: string;
  gradedAt: string | null;
  assignment: { _id: string; title: string; slug: string; dueDate?: string | null } | string;
}

export interface MySubmissionList {
  count: number;
  submissions: MySubmission[];
}

export interface MyAssignmentRow {
  _id: string;
  title: string;
  slug: string;
  published: boolean;
  dueDate?: string | null;
  submissions: number;
  graded: number;
}

export interface MyAssignmentList {
  count: number;
  assignments: MyAssignmentRow[];
}

// One submission as the grading screen sees it: who sent it, the work itself
// and the grade so far.
export interface SubmissionRow {
  _id: string;
  text: string;
  link: string;
  createdAt: string;
  grade: number | null;
  feedback: string;
  gradedAt: string | null;
  user?: { _id?: string; name?: string; slug?: string };
}

export interface SubmissionList {
  count: number;
  submissions: SubmissionRow[];
}

export interface NewAssignmentPayload {
  title: string;
  brief: string;
  dueDate: string | null;
  published: boolean;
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

interface AssignmentListResponse {
  count: number;
  assignments: Assignment[];
}

// Development points at the local Express server; the production build
// swaps in environment.prod.ts with the deployed API URL.
const API_URL = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  // Unread notifications for the header badge.
  readonly unreadCount = signal(0);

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

  gradeQuiz(quizId: string, answers: Answer[]): Observable<GradeResult> {
    return this.http.post<GradeResult>(
      `${API_URL}/quizzes/${quizId}/grade`,
      { answers },
      { headers: this.authHeaders },
    );
  }

  // Instructor view of one quiz: everyone's attempts, newest first.
  getQuizAttempts(quizId: string): Observable<QuizAttemptList> {
    return this.http.get<QuizAttemptList>(`${API_URL}/quizzes/${quizId}/attempts`, { headers: this.authHeaders });
  }

  // Per-question accuracy for the instructor who owns the quiz.
  getQuizAnalysis(quizId: string): Observable<QuizAnalysis> {
    return this.http.get<QuizAnalysis>(`${API_URL}/quizzes/${quizId}/analysis`, { headers: this.authHeaders });
  }

  // The same rows as a CSV file. The server owns the escaping and the filename.
  downloadQuizAttemptsCsv(quizId: string): Observable<Blob> {
    return this.http.get(`${API_URL}/quizzes/${quizId}/attempts.csv`, {
      headers: this.authHeaders,
      responseType: 'blob',
    });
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
    avatarUrl?: string;
  }): Observable<InstructorProfile> {
    return this.http.put<InstructorProfile>(`${API_URL}/instructors/me`, data, {
      headers: this.authHeaders,
    });
  }

  getFollowStatus(slug: string): Observable<FollowStatus> {
    return this.http.get<FollowStatus>(`${API_URL}/instructors/${slug}/follow`, {
      headers: this.authHeaders,
    });
  }

  followInstructor(slug: string): Observable<FollowStatus> {
    return this.http.post<FollowStatus>(`${API_URL}/instructors/${slug}/follow`, {}, {
      headers: this.authHeaders,
    });
  }

  unfollowInstructor(slug: string): Observable<FollowStatus> {
    return this.http.delete<FollowStatus>(`${API_URL}/instructors/${slug}/follow`, {
      headers: this.authHeaders,
    });
  }

  getNotifications(): Observable<NotificationList> {
    return this.http.get<NotificationList>(`${API_URL}/notifications`, {
      headers: this.authHeaders,
    });
  }

  getMyProgress(): Observable<TraineeProgress> {
    return this.http.get<TraineeProgress>(`${API_URL}/quizzes/my/progress`, {
      headers: this.authHeaders,
    });
  }

  getAssignments(): Observable<AssignmentListResponse> {
    return this.http.get<AssignmentListResponse>(`${API_URL}/assignments`);
  }

  submitAssignment(
    assignmentId: string,
    work: { text: string; link: string },
  ): Observable<{ submissionId: string; resubmitted: boolean }> {
    return this.http.post<{ submissionId: string; resubmitted: boolean }>(
      `${API_URL}/assignments/${assignmentId}/submit`,
      work,
      { headers: this.authHeaders },
    );
  }

  getMySubmissions(): Observable<MySubmissionList> {
    return this.http.get<MySubmissionList>(`${API_URL}/assignments/my/submissions`, {
      headers: this.authHeaders,
    });
  }

  createAssignment(payload: NewAssignmentPayload): Observable<Assignment> {
    return this.http.post<Assignment>(`${API_URL}/assignments`, payload, {
      headers: this.authHeaders,
    });
  }

  getMyAssignments(): Observable<MyAssignmentList> {
    return this.http.get<MyAssignmentList>(`${API_URL}/assignments/my/assignments`, {
      headers: this.authHeaders,
    });
  }

  getAssignmentSubmissions(assignmentId: string): Observable<SubmissionList> {
    return this.http.get<SubmissionList>(`${API_URL}/assignments/${assignmentId}/submissions`, {
      headers: this.authHeaders,
    });
  }

  gradeSubmission(
    submissionId: string,
    grading: { grade: number; feedback: string },
  ): Observable<SubmissionRow> {
    return this.http.put<SubmissionRow>(
      `${API_URL}/assignments/submissions/${submissionId}/grade`,
      grading,
      { headers: this.authHeaders },
    );
  }

  markNotificationsRead(): Observable<{ unread: number }> {
    return this.http.post<{ unread: number }>(`${API_URL}/notifications/read-all`, {}, {
      headers: this.authHeaders,
    });
  }
}
