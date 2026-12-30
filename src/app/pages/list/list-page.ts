import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { GiftService } from '../../core/gift.service';
import { Gift, GiftList, GiftState, GiftStatus } from '../../core/models';
import { GiftCardComponent } from './components/gift-card/gift-card.component';
import { GiftEditorComponent } from './components/gift-editor/gift-editor.component';

@Component({
  standalone: true,
  imports: [RouterLink, GiftCardComponent, GiftEditorComponent],
  templateUrl: './list-page.html',
  styleUrl: './list-page.scss',
})
export class ListPage {
  protected readonly auth = inject(AuthStore);
  private readonly giftsApi = inject(GiftService);
  protected readonly lists = signal<GiftList[]>([]);
  protected readonly gifts = signal<Gift[]>([]);
  protected readonly states = signal<GiftState[]>([]);
  protected readonly pendingActions = signal<string[]>([]);
  protected readonly activeListId = signal('main');
  protected readonly statusFilter = signal<GiftStatus | 'all'>('all');
  protected readonly error = signal('');
  protected readonly success = signal('');
  private readonly destroyRef = inject(DestroyRef);
  protected giftName = '';
  protected giftDescription = '';
  protected editingGiftId = '';
  protected giftEditorOpen = false;
  protected giftDescriptionOpen = false;
  private unsubLists: (() => void) | null = null;
  private unsubGifts: (() => void) | null = null;
  private unsubStates: (() => void) | null = null;
  private watchedListId = '';

  constructor() {
    effect(() => {
      if (this.auth.allowed() && !this.unsubLists) {
        this.unsubLists = this.giftsApi.watchLists((lists) => {
          this.lists.set(lists);
          const activeLists = lists.filter((list) => list.archived !== true);
          const activeStillExists = activeLists.some((list) => list.id === this.activeListId());
          if (!activeStillExists) {
            this.activeListId.set(activeLists[0]?.id ?? '');
          }
          this.watchActiveList();
        }, () => {
          this.stopListWatch();
        });
      } else if (!this.auth.allowed() && this.unsubLists) {
        this.stopListWatch();
      }
    });
    this.destroyRef.onDestroy(() => this.stopAllWatchers());
  }

  protected activeList(): GiftList | null {
    return this.activeLists().find((list) => list.id === this.activeListId()) ?? null;
  }

  protected activeLists(): GiftList[] {
    return this.lists().filter((list) => list.archived !== true);
  }

  protected stateFor(giftId: string): GiftState | null {
    return this.states().find((state) => state.id === giftId) ?? null;
  }

  protected isAdmin(): boolean {
    const list = this.activeList();
    return this.auth.admin() || !!(list && this.auth.user() && list.adminIds.includes(this.auth.user()!.uid));
  }

  protected isRecipient(): boolean {
    const list = this.activeList();
    return !!(list?.obdarowanyUserId && list.obdarowanyUserId === this.auth.user()?.uid);
  }

  protected canSeeState(): boolean {
    const list = this.activeList();
    return !this.isRecipient() || list?.hideGiftStatus !== true;
  }

  protected filteredGifts(): Gift[] {
    const filter = this.statusFilter();
    const gifts = filter === 'all'
      ? this.gifts()
      : this.gifts().filter((gift) => this.stateFor(gift.id)?.status === filter);
    const statusOrder: Record<GiftStatus, number> = {
      free: 0,
      reserved: 1,
      purchased: 2,
    };
    return [...gifts].sort((a, b) => {
      const aStatus = this.stateFor(a.id)?.status;
      const bStatus = this.stateFor(b.id)?.status;
      const statusDifference = (aStatus ? statusOrder[aStatus] : 3) - (bStatus ? statusOrder[bStatus] : 3);
      return statusDifference || a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' });
    });
  }

  protected setStatusFilter(filter: GiftStatus | 'all'): void {
    this.statusFilter.set(filter);
  }

  protected isReservedByMe(giftId: string): boolean {
    const state = this.stateFor(giftId);
    return state?.reservedByUid === this.auth.user()?.uid;
  }

  protected async reserve(giftId: string): Promise<void> {
    this.error.set('');
    const previous = this.stateFor(giftId);
    this.setPending(giftId, true);
    try {
      this.setOptimisticState(giftId, {
        id: giftId,
        status: 'reserved',
        reservedByUid: this.auth.user()!.uid,
        reservedByName: this.auth.user()?.displayName ?? this.auth.user()?.email ?? 'Uczestnik',
        reservedAt: null,
        purchasedAt: null,
      });
      await this.giftsApi.reserve(
        this.activeListId(),
        giftId,
        this.auth.user()!.uid,
        this.auth.user()?.displayName ?? this.auth.user()?.email ?? 'Uczestnik',
      );
    } catch (error) {
      if (previous) this.setOptimisticState(giftId, previous);
      this.error.set(error instanceof Error ? error.message : 'Nie udało się zarezerwować prezentu.');
    } finally {
      this.setPending(giftId, false);
    }
  }

  protected async release(giftId: string): Promise<void> {
    this.error.set('');
    const previous = this.stateFor(giftId);
    this.setPending(giftId, true);
    try {
      this.setOptimisticState(giftId, {
        id: giftId,
        status: 'free',
        reservedByUid: null,
        reservedByName: null,
        reservedAt: null,
        purchasedAt: null,
      });
      await this.giftsApi.releaseReservation(this.activeListId(), giftId);
    } catch (error) {
      if (previous) this.setOptimisticState(giftId, previous);
      this.error.set(error instanceof Error ? error.message : 'Nie udało się cofnąć rezerwacji.');
    } finally {
      this.setPending(giftId, false);
    }
  }

  protected async purchased(giftId: string): Promise<void> {
    this.error.set('');
    const previous = this.stateFor(giftId);
    this.setPending(giftId, true);
    try {
      this.setOptimisticState(giftId, {
        ...previous!,
        status: 'purchased',
        purchasedAt: null,
      });
      await this.giftsApi.markPurchased(this.activeListId(), giftId);
    } catch (error) {
      if (previous) this.setOptimisticState(giftId, previous);
      this.error.set(error instanceof Error ? error.message : 'Nie udało się zmienić statusu.');
    } finally {
      this.setPending(giftId, false);
    }
  }

  protected async undoPurchased(giftId: string): Promise<void> {
    this.error.set('');
    const previous = this.stateFor(giftId);
    this.setPending(giftId, true);
    try {
      this.setOptimisticState(giftId, {
        ...previous!,
        status: 'reserved',
        purchasedAt: null,
      });
      await this.giftsApi.markReserved(this.activeListId(), giftId);
    } catch (error) {
      if (previous) this.setOptimisticState(giftId, previous);
      this.error.set(error instanceof Error ? error.message : 'Nie udało się cofnąć kupienia.');
    } finally {
      this.setPending(giftId, false);
    }
  }

  protected isPending(giftId: string): boolean {
    return this.pendingActions().includes(giftId);
  }

  private setPending(giftId: string, pending: boolean): void {
    this.pendingActions.set(
      pending
        ? [...this.pendingActions().filter((id) => id !== giftId), giftId]
        : this.pendingActions().filter((id) => id !== giftId),
    );
  }

  private setOptimisticState(giftId: string, state: GiftState): void {
    this.states.set([
      ...this.states().filter((item) => item.id !== giftId),
      state,
    ]);
  }

  protected async signIn(): Promise<void> {
    await this.auth.signIn();
  }

  protected async signOut(): Promise<void> {
    if (window.confirm('Czy na pewno chcesz się wylogować?')) {
      await this.auth.signOut();
    }
  }

  protected async saveGift(): Promise<void> {
    this.error.set('');
    this.success.set('');
    try {
      if (!this.giftName.trim()) throw new Error('Podaj nazwę prezentu.');
      if (this.editingGiftId) {
        await this.giftsApi.updateGift(
          this.activeListId(),
          this.editingGiftId,
          this.giftName.trim(),
          this.giftDescription.trim(),
        );
        this.success.set('Prezent został zapisany.');
      } else {
        await this.giftsApi.addGift(
          this.activeListId(),
          this.auth.user()!.uid,
          this.giftName.trim(),
          this.giftDescription.trim(),
        );
        this.success.set('Prezent został dodany.');
      }
      this.giftName = '';
      this.giftDescription = '';
      this.editingGiftId = '';
      this.giftEditorOpen = false;
      this.giftDescriptionOpen = false;
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Nie udało się zapisać prezentu.');
    }
  }

  protected editGift(gift: Gift): void {
    this.giftEditorOpen = true;
    this.editingGiftId = gift.id;
    this.giftName = gift.name;
    this.giftDescription = gift.description;
    this.giftDescriptionOpen = !!gift.description;
  }

  protected async deleteGift(giftId: string): Promise<void> {
    if (!window.confirm('Czy na pewno chcesz usunąć ten prezent?')) return;
    this.error.set('');
    this.success.set('');
    try {
      await this.giftsApi.deleteGift(this.activeListId(), giftId);
      this.success.set('Prezent został usunięty.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Nie udało się usunąć prezentu.');
    }
  }

  protected cancelGiftEdit(): void {
    this.editingGiftId = '';
    this.giftName = '';
    this.giftDescription = '';
    this.giftEditorOpen = false;
    this.giftDescriptionOpen = false;
  }

  protected openGiftEditor(): void {
    this.editingGiftId = '';
    this.giftName = '';
    this.giftDescription = '';
    this.giftEditorOpen = true;
    this.giftDescriptionOpen = false;
  }

  protected toggleGiftDescription(): void {
    this.giftDescriptionOpen = !this.giftDescriptionOpen;
    if (!this.giftDescriptionOpen) this.giftDescription = '';
  }

  private watchActiveList(): void {
    const listId = this.activeListId();
    if (!listId || listId === this.watchedListId) return;

    this.unsubGifts?.();
    this.unsubStates?.();
    this.watchedListId = listId;
    this.gifts.set([]);
    this.states.set([]);
    this.unsubGifts = this.giftsApi.watchGifts(listId, (gifts) => this.gifts.set(gifts));
    this.unsubStates = this.giftsApi.watchStates(listId, (states) => this.states.set(states));
  }

  protected selectList(listId: string): void {
    this.activeListId.set(listId);
    this.watchActiveList();
  }

  private stopListWatch(): void {
    this.unsubLists?.();
    this.unsubLists = null;
  }

  private stopAllWatchers(): void {
    this.stopListWatch();
    this.unsubGifts?.();
    this.unsubStates?.();
    this.unsubGifts = null;
    this.unsubStates = null;
    this.watchedListId = '';
  }
}
