import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, AppNotification } from './api';
import { AuthService } from './auth';

@Component({
  selector: 'app-notifications',
  imports: [RouterLink],
  template: `
    <section class="box rise-in">
      <h2>Notifications</h2>
      @if (!auth.loggedIn()) {
        <p class="state"><a routerLink="/login">Log in</a> to see your notifications.</p>
      } @else if (loading()) {
        <p class="state">Loading...</p>
      } @else if (items().length === 0) {
        <p class="state">Nothing yet. Follow an instructor to hear about their new quizzes.</p>
      } @else {
        <ul class="list">
          @for (n of items(); track n._id) {
            <li [class.unread]="!n.read">
              @if (n.quiz) {
                <a [routerLink]="['/quizzes', n.quiz.slug]">{{ n.message }}</a>
              } @else {
                <span>{{ n.message }}</span>
              }
              <time class="when">{{ n.createdAt.slice(0, 10) }}</time>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .box {
      max-width: 40rem;
    }
    h2 {
      font-size: clamp(1.6rem, 4vw, 2.2rem);
      font-weight: 800;
    }
    .state {
      color: var(--muted);
    }
    .state a,
    .list a {
      color: var(--accent-2);
    }
    .list {
      list-style: none;
      padding: 0;
      display: grid;
      gap: 0.6rem;
    }
    .list li {
      display: grid;
      gap: 0.2rem;
      padding: 0.8rem 1rem;
      border-radius: 0.8rem;
      background: var(--surface);
      border: 1px solid var(--surface-border);
    }
    .list li.unread {
      border-color: var(--accent-2);
    }
    .when {
      font-size: 0.75rem;
      color: var(--muted);
    }
  `,
})
export class Notifications implements OnInit {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly items = signal<AppNotification[]>([]);
  protected readonly loading = signal(true);

  ngOnInit(): void {
    if (!this.auth.loggedIn()) return;
    this.api.getNotifications().subscribe({
      next: (res) => {
        this.items.set(res.notifications);
        this.loading.set(false);
        if (res.unread > 0) {
          this.api.markNotificationsRead().subscribe({ next: () => this.api.unreadCount.set(0) });
        }
      },
      error: () => this.loading.set(false),
    });
  }
}
