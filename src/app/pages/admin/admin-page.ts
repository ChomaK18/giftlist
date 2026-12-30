import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { GiftService } from '../../core/gift.service';
import { Gift, GiftList } from '../../core/models';
import { AllowedUsersComponent } from './components/allowed-users/allowed-users.component';
import { ListManagerComponent } from './components/list-manager/list-manager.component';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, AllowedUsersComponent, ListManagerComponent],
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
  protected readonly allowedUsersLoaded = signal(false);

  protected listName = '';
  protected listDescription = '';
  protected giftName = '';
  protected giftDescription = '';
  protected editingGiftId = '';
  protected allowedEmail = '';
  protected allowedName = '';
  protected obdarowanyUid = '';
  protected hideStatus = false;
  protected listEditorOpen = false;
  protected listDescriptionOpen = false;

  constructor() {
    effect(() => {
      if (this.auth.admin() && !this.allowedUsersLoaded()) {
        void this.loadAllowedUsers();
      }
    });

    const unsub = this.api.watchLists((lists) => {
      this.lists.set(lists);
      const firstActive = lists.find((list) => list.archived !== true);
      if (!this.activeListId() && firstActive) {
        this.selectList(firstActive.id);
      }
    });
    this.destroyRef.onDestroy(unsub);
  }

  protected activeList(): GiftList | null {
    return this.lists().find((list) => list.id === this.activeListId()) ?? null;
  }

  protected activeLists(): GiftList[] {
    return this.lists().filter((list) => list.archived !== true);
  }

  protected archivedLists(): GiftList[] {
    return this.lists().filter((list) => list.archived === true);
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
        sortOrder: this.lists().length,
      });
      this.listName = '';
      this.listDescription = '';
      this.listDescriptionOpen = false;
      this.listEditorOpen = false;
      this.activeListId.set(id);
      this.success.set('Lista została utworzona.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async deleteList(listId?: string): Promise<void> {
    const list = listId ? this.lists().find((item) => item.id === listId) : this.activeList();
    if (!list) return;
    if (!window.confirm(`Czy na pewno chcesz usunąć listę „${list.name}” wraz z wszystkimi prezentami?`)) return;

    this.clearMessages();
    try {
      await this.api.deleteList(list.id);
      this.activeListId.set('');
      this.gifts.set([]);
      this.success.set('Lista została usunięta.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async archiveList(listId: string): Promise<void> {
    const list = this.lists().find((item) => item.id === listId);
    if (!list || !window.confirm(`Czy na pewno chcesz zarchiwizować listę „${list.name}”?`)) return;

    this.clearMessages();
    try {
      await this.api.archiveList(list.id);
      if (this.activeListId() === list.id) this.activeListId.set('');
      this.success.set('Lista została zarchiwizowana.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected async restoreList(listId: string): Promise<void> {
    const list = this.lists().find((item) => item.id === listId);
    if (!list) return;

    this.clearMessages();
    try {
      await this.api.restoreList(list.id);
      this.success.set('Lista została przywrócona.');
    } catch (error) {
      this.error.set(this.errorMessage(error));
    }
  }

  protected openListEditor(): void {
    this.listName = '';
    this.listDescription = '';
    this.listDescriptionOpen = false;
    this.listEditorOpen = true;
  }

  protected cancelListEditor(): void {
    this.listName = '';
    this.listDescription = '';
    this.listDescriptionOpen = false;
    this.listEditorOpen = false;
  }

  protected toggleListDescription(): void {
    this.listDescriptionOpen = !this.listDescriptionOpen;
    if (!this.listDescriptionOpen) this.listDescription = '';
  }

  protected async moveList(index: number, direction: -1 | 1): Promise<void> {
    const target = index + direction;
    const activeLists = this.activeLists();
    if (target < 0 || target >= activeLists.length) return;
    const reordered = [...activeLists];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    this.lists.set([...reordered, ...this.archivedLists()]);
    this.clearMessages();
    try {
      await this.api.reorderLists(reordered);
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
      this.allowedUsersLoaded.set(true);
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
