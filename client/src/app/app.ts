import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { ApiService } from './api';
import { AuthService } from './auth';


@Component({
  imports: [RouterOutlet, RouterLink],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);

  protected readonly api = inject(ApiService);

  private readonly router = inject(Router);

  // The header collapses into a menu when the row cannot hold every link.
  protected readonly menuOpen = signal(false);

  constructor() {
    // Students see a badge for new quizzes from instructors they follow.
    if (this.auth.user()?.role === 'trainee') {
      this.api.getNotifications().subscribe({
        next: (res) => this.api.unreadCount.set(res.unread),
        error: () => undefined,
      });
    }
  }

  protected readonly resent = signal(false);

  protected resend(): void {
    this.auth.resendVerification().subscribe({ next: () => this.resent.set(true) });
  }

  protected logout(): void {
    this.auth.logout();
    this.menuOpen.set(false);
    // Logging out always lands on the home page, wherever it was pressed.
    void this.router.navigateByUrl('/');
  }
}
