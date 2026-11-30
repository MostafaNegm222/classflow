import { Routes } from '@angular/router';
import { QuizList } from './quiz-list';
import { QuizDetail } from './quiz-detail';
import { Login } from './login';
import { Signup } from './signup';

export const routes: Routes = [
  { path: '', component: QuizList },
  { path: 'login', component: Login },
  { path: 'signup', component: Signup },
  { path: 'quizzes/:slug', component: QuizDetail },
];
