import { Component, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from './core/auth.store';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthStore);
  private readonly document = inject(DOCUMENT);
  protected readonly darkMode = signal(this.document.documentElement.dataset['theme'] === 'dark');

  protected toggleTheme(): void {
    const dark = !this.darkMode();
    this.darkMode.set(dark);
    this.document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
    localStorage.setItem('giftlist-theme', dark ? 'dark' : 'light');
  }
}
