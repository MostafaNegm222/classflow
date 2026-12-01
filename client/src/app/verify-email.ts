import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService, authErrorMessage } from './auth';

@Component({
  selector: 'app-verify-email',
  imports: [RouterLink],
  template: `
    <section class="auth-card rise-in">
      <h2>Email verification</h2>
      @switch (state()) {
        @case ('working') {
          <p class="sub">Checking your link...</p>
        }
        @case ('ok') {
          <p class="ok" role="status">Your email is confirmed. Thanks!</p>
          <p class="swap"><a routerLink="/">Go to the quizzes</a></p>
        }
        @default {
          <p class="error" role="alert">{{ message() }}</p>
          <p class="swap"><a routerLink="/login">Log in to get a new link</a></p>
        }
      }
    </section>
  `,
  styleUrl: './auth.css',
})
export class VerifyEmail implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly token = this.query.get('token') ?? '';
  private readonly uid = this.query.get('uid') ?? '';

  protected readonly state = signal<'working' | 'ok' | 'failed'>('working');
  protected readonly message = signal('');

  ngOnInit(): void {
    if (!this.token || !this.uid) {
      this.message.set('This verification link is missing its token.');
      this.state.set('failed');
      return;
    }
    this.auth.verifyEmail(this.uid, this.token).subscribe({
      next: () => this.state.set('ok'),
      error: (err) => {
        this.message.set(authErrorMessage(err, 'Verification failed. The link may have expired.'));
        this.state.set('failed');
      },
    });
  }
}
