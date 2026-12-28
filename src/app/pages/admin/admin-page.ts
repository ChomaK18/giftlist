import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { GiftService } from '../../core/gift.service';
import { Gift, GiftList } from '../../core/models';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.scss',
})
export class AdminPage {
  protected readonly auth = inject(AuthStore);
  private readonly api = inject(GiftService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lists = signal<GiftList[]>([]);
  protected readonly gifts = signal<Gift[]>([]);
  protected readonly activeListId = signal('');
  protected readonly allowedUsers = signal<{ id: string; email: string; displayName: string | null; active: boolean }[]>([]);
  protected readonly error = signal('');
  protected readonly success = signal('');

  protected listName = '';
  protected listDescription = '';
  protected giftName = '';
  protected giftDescription = '';
  protected editingGiftId = '';
  protected allowedEmail = '';
  protected allowedName = '';
  protected obdarowanyUid = '';
  protected hideStatus = false;

  constructor() {
    const unsub = this.api.watchLists((lists) => {
      this.lists.set(lists);
      if (!this.activeListId() && lists.length) {
        this.selectList(lists[0].id);
      }
    });
    this.destroyRef.onDestroy(unsub);
  }

  protected activeList(): GiftList | null {
    return this.lists().find((list) => list.id === this.activeListId()) ?? null;
  }

  protected isAdmin(): boolean {
    if (this.auth.admin()) return true;
    const list = this.activeList();
    return !!(list && this.auth.user() && list.adminIds.includes(this.auth.user()!.uid));
  }

  protected async createList(): Promise<void> {
    this.clearMessages();
    try {
      const id = await this.api.createList({
        name: this.listName,
        description: this.listDescription,
        uid: this.auth.user()!.uid,
      });
      this.listName = '';
      this.listDescription = '';
      this.activeListId.set(id);
      this.success.set('Lista została utworzona.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected selectList(id: string): void {
    this.activeListId.set(id);
    const list = this.lists().find((item) => item.id === id);
    if (list) {
      this.obdarowanyUid = list.obdarowanyUserId ?? '';
      this.hideStatus = list.hideGiftStatus;
    }
    this.destroyRef.onDestroy(this.api.watchGifts(id, (gifts) => this.gifts.set(gifts)));
  }

  protected async saveGift(): Promise<void> {
    this.clearMessages();
    try {
      if (!this.giftName.trim()) throw new Error('Podaj nazwę prezentu.');
      if (this.editingGiftId) {
        await this.api.updateGift(this.activeListId(), this.editingGiftId, this.giftName.trim(), this.giftDescription.trim());
      } else {
        await this.api.addGift(this.activeListId(), this.auth.user()!.uid, this.giftName.trim(), this.giftDescription.trim());
      }
      this.giftName = '';
      this.giftDescription = '';
      this.editingGiftId = '';
      this.success.set('Prezent został zapisany.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected editGift(gift: Gift): void {
    this.editingGiftId = gift.id;
    this.giftName = gift.name;
    this.giftDescription = gift.description;
  }

  protected async deleteGift(giftId: string): Promise<void> {
    this.clearMessages();
    try {
      await this.api.deleteGift(this.activeListId(), giftId);
      this.success.set('Prezent został usunięty.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async saveRecipientSettings(): Promise<void> {
    this.clearMessages();
    try {
      await this.api.updateList(this.activeListId(), {
        obdarowanyUserId: this.obdarowanyUid.trim() || null,
        hideGiftStatus: this.hideStatus,
      });
      this.success.set('Ustawienia obdarowywanego zostały zapisane.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async loadAllowedUsers(): Promise<void> {
    try {
      this.allowedUsers.set(await this.api.allowedUsers());
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async addAllowedUser(): Promise<void> {
    this.clearMessages();
    try {
      await this.api.addAllowedUser(this.allowedEmail, this.allowedName);
      this.allowedEmail = '';
      this.allowedName = '';
      await this.loadAllowedUsers();
      this.success.set('Osoba została dodana.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async removeAllowedUser(email: string): Promise<void> {
    this.clearMessages();
    try {
      await this.api.removeAllowedUser(email);
      await this.loadAllowedUsers();
      this.success.set('Dostęp został wyłączony.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  private clearMessages(): void {
    this.error.set('');
    this.success.set('');
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Wystąpił nieoczekiwany błąd.';
  }
}
