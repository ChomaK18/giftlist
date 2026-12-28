import { Injectable, computed, inject, signal } from '@angular/core';
import { User, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { FIREBASE_AUTH, FIREBASE_DB } from './firebase.provider';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly auth = inject(FIREBASE_AUTH) as ReturnType<typeof import('firebase/auth').getAuth>;
  private readonly db = inject(FIREBASE_DB) as ReturnType<typeof import('firebase/firestore').getFirestore>;
  readonly user = signal<User | null>(null);
  readonly allowed = signal(false);
  readonly admin = signal(false);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly canUseApp = computed(() => this.user() !== null && this.allowed());

  constructor() {
    onAuthStateChanged(this.auth, async (user) => {
      this.loading.set(true);
      this.user.set(user);
      this.error.set('');
      if (!user?.email) {
        this.allowed.set(false);
        this.admin.set(false);
        this.loading.set(false);
        return;
      }
      const emailId = this.normalizeEmail(user.email);
      try {
        const [allowedSnap, adminSnap] = await Promise.all([
          getDoc(doc(this.db, 'allowedUsers', emailId)),
          getDoc(doc(this.db, 'admins', user.uid)),
        ]);
        this.allowed.set(allowedSnap.exists() && allowedSnap.data()['active'] === true);
        this.admin.set(adminSnap.exists());
      } catch (error) {
        this.allowed.set(false);
        this.admin.set(false);
        this.error.set(
          error instanceof Error
            ? `Nie udało się sprawdzić uprawnień: ${error.message}`
            : 'Nie udało się sprawdzić uprawnień w Firestore.',
        );
      } finally {
        this.loading.set(false);
      }
    });
  }

  async signIn(): Promise<void> {
    await signInWithPopup(this.auth, new GoogleAuthProvider());
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }
}
