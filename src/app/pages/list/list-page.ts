import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { GiftService } from '../../core/gift.service';
import { Gift, GiftList, GiftState } from '../../core/models';

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './list-page.html',
  styleUrl: './list-page.scss',
})
export class ListPage {
  protected readonly auth = inject(AuthStore);
  private readonly giftsApi = inject(GiftService);
  protected readonly lists = signal<GiftList[]>([]);
  protected readonly gifts = signal<Gift[]>([]);
  protected readonly states = signal<GiftState[]>([]);
  protected readonly activeListId = signal('main');
  protected readonly error = signal('');
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const unsubLists = this.giftsApi.watchLists((lists) => {
      this.lists.set(lists);
      if (lists.length && !lists.some((list) => list.id === this.activeListId())) {
        this.activeListId.set(lists[0].id);
      }
      this.watchActiveList();
    });
    this.destroyRef.onDestroy(unsubLists);
  }

  protected activeList(): GiftList | null {
    return this.lists().find((list) => list.id === this.activeListId()) ?? null;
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

  protected isReservedByMe(giftId: string): boolean {
    const state = this.stateFor(giftId);
    return state?.reservedByUid === this.auth.user()?.uid;
  }

  protected async reserve(giftId: string): Promise<void> {
    this.error.set('');
    try {
      await this.giftsApi.reserve(
        this.activeListId(),
        giftId,
        this.auth.user()!.uid,
        this.auth.user()?.displayName ?? this.auth.user()?.email ?? 'Uczestnik',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Nie udało się zarezerwować prezentu.');
    }
  }

  protected async release(giftId: string): Promise<void> {
    this.error.set('');
    try {
      await this.giftsApi.releaseReservation(this.activeListId(), giftId);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Nie udało się cofnąć rezerwacji.');
    }
  }

  protected async purchased(giftId: string): Promise<void> {
    this.error.set('');
    try {
      await this.giftsApi.markPurchased(this.activeListId(), giftId);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Nie udało się zmienić statusu.');
    }
  }

  protected async signIn(): Promise<void> {
    await this.auth.signIn();
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
  }

  private watchActiveList(): void {
    const listId = this.activeListId();
    this.destroyRef.onDestroy(this.giftsApi.watchGifts(listId, (gifts) => this.gifts.set(gifts)));
    this.destroyRef.onDestroy(this.giftsApi.watchStates(listId, (states) => this.states.set(states)));
  }

  protected selectList(listId: string): void {
    this.activeListId.set(listId);
    this.watchActiveList();
  }
}
