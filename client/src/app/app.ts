import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './auth';


@Component({
  imports: [RouterOutlet, RouterLink],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);

  protected readonly resent = signal(false);

  protected resend(): void {
    this.auth.resendVerification().subscribe({ next: () => this.resent.set(true) });
  }

  protected logout(): void {
    this.auth.logout();
  }
}
