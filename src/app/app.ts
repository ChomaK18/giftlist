import { Component, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';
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
  private readonly swUpdate = inject(SwUpdate);
  protected readonly darkMode = signal(this.document.documentElement.dataset['theme'] === 'dark');
  protected readonly updateAvailable = signal(false);

  constructor() {
    if (this.swUpdate.isEnabled) {
      this.swUpdate.versionUpdates
        .pipe(filter((event): event is VersionReadyEvent => event.type === 'VERSION_READY'))
        .subscribe(() => this.updateAvailable.set(true));

      void this.checkForUpdate();
      window.setInterval(() => void this.checkForUpdate(), 60 * 60 * 1000);
    }
  }

  protected reloadForUpdate(): void {
    this.document.defaultView?.location.reload();
  }

  private async checkForUpdate(): Promise<void> {
    try {
      await this.swUpdate.checkForUpdate();
    } catch {
      // The app keeps working offline if an update check cannot reach the server.
    }
  }

  protected toggleTheme(): void {
    const dark = !this.darkMode();
    this.darkMode.set(dark);
    this.document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
    localStorage.setItem('giftlist-theme', dark ? 'dark' : 'light');
  }
}
