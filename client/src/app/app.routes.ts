import { Routes } from '@angular/router';
import { QuizList } from './quiz-list';
import { QuizDetail } from './quiz-detail';
import { QuizNew } from './quiz-new';
import { Login } from './login';
import { Signup } from './signup';
import { ForgotPassword } from './forgot-password';
import { ResetPassword } from './reset-password';
import { VerifyEmail } from './verify-email';
import { InstructorProfilePage } from './instructor-profile';
import { ProfileEdit } from './profile-edit';
import { Notifications } from './notifications';
import { Privacy } from './privacy';
import { Admin } from './admin';
import { Progress } from './progress';
import { Assignments } from './assignments';
import { Grading } from './grading';

export const routes: Routes = [
  { path: '', component: QuizList },
  { path: 'login', component: Login },
  { path: 'signup', component: Signup },
  { path: 'forgot-password', component: ForgotPassword },
  { path: 'reset-password', component: ResetPassword },
  { path: 'verify-email', component: VerifyEmail },
  { path: 'privacy', component: Privacy },
  { path: 'admin', component: Admin },
  { path: 'profile', component: ProfileEdit },
  { path: 'notifications', component: Notifications },
  { path: 'progress', component: Progress },
  { path: 'assignments', component: Assignments },
  { path: 'grading', component: Grading },
  { path: 'instructors/:slug', component: InstructorProfilePage },
  // "quizzes/new" must come before "quizzes/:slug" so "new" is not read as a slug.
  { path: 'quizzes/new', component: QuizNew },
  { path: 'quizzes/:slug', component: QuizDetail },
];
