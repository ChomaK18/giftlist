import { Injectable, inject } from '@angular/core';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  Unsubscribe,
  Timestamp,
} from 'firebase/firestore';
import { FIREBASE_DB } from './firebase.provider';
import { Gift, GiftList, GiftState } from './models';

@Injectable({ providedIn: 'root' })
export class GiftService {
  private readonly db = inject(FIREBASE_DB) as ReturnType<typeof import('firebase/firestore').getFirestore>;

  watchLists(callback: (lists: GiftList[]) => void): Unsubscribe {
    return onSnapshot(query(collection(this.db, 'lists'), orderBy('updatedAt', 'desc')), (snap) =>
      callback(snap.docs.map((item) => ({ id: item.id, ...item.data() } as GiftList))),
    );
  }

  watchGifts(listId: string, callback: (gifts: Gift[]) => void): Unsubscribe {
    return onSnapshot(query(collection(this.db, 'lists', listId, 'gifts'), orderBy('createdAt', 'asc')), (snap) =>
      callback(snap.docs.map((item) => ({ id: item.id, ...item.data() } as Gift))),
    );
  }

  watchStates(listId: string, callback: (states: GiftState[]) => void): Unsubscribe {
    return onSnapshot(collection(this.db, 'lists', listId, 'giftStates'), (snap) =>
      callback(snap.docs.map((item) => ({ id: item.id, ...item.data() } as GiftState))),
    );
  }

  async createList(input: {
    name: string;
    description: string;
    uid: string;
  }): Promise<string> {
    const id = `list_${crypto.randomUUID()}`;
    await setDoc(doc(this.db, 'lists', id), {
      name: input.name,
      description: input.description,
      adminIds: [input.uid],
      participantIds: [input.uid],
      obdarowanyUserId: null,
      hideGiftStatus: false,
      createdBy: input.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  }

  async updateList(listId: string, data: Partial<GiftList>): Promise<void> {
    await updateDoc(doc(this.db, 'lists', listId), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  }

  async addGift(listId: string, uid: string, name: string, description: string): Promise<void> {
    const giftId = crypto.randomUUID();
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'lists', listId, 'gifts', giftId), {
      name,
      description,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(this.db, 'lists', listId, 'giftStates', giftId), {
      status: 'free',
      reservedByUid: null,
      reservedByName: null,
      reservedAt: null,
      purchasedAt: null,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  }

  async updateGift(listId: string, giftId: string, name: string, description: string): Promise<void> {
    await updateDoc(doc(this.db, 'lists', listId, 'gifts', giftId), {
      name,
      description,
      updatedAt: serverTimestamp(),
    });
  }

  async deleteGift(listId: string, giftId: string): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'lists', listId, 'gifts', giftId));
    batch.delete(doc(this.db, 'lists', listId, 'giftStates', giftId));
    await batch.commit();
  }

  async reserve(listId: string, giftId: string, uid: string, displayName: string): Promise<void> {
    await runTransaction(this.db, async (transaction) => {
      const stateRef = doc(this.db, 'lists', listId, 'giftStates', giftId);
      const snap = await transaction.get(stateRef);
      if (!snap.exists()) throw new Error('Nie znaleziono stanu prezentu.');
      const state = snap.data();
      if (state['status'] !== 'free') throw new Error('Ten prezent został już zarezerwowany.');
      transaction.update(stateRef, {
        status: 'reserved',
        reservedByUid: uid,
        reservedByName: displayName,
        reservedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  async releaseReservation(listId: string, giftId: string): Promise<void> {
    await updateDoc(doc(this.db, 'lists', listId, 'giftStates', giftId), {
      status: 'free',
      reservedByUid: null,
      reservedByName: null,
      reservedAt: null,
      purchasedAt: null,
      updatedAt: serverTimestamp(),
    });
  }

  async markPurchased(listId: string, giftId: string): Promise<void> {
    await updateDoc(doc(this.db, 'lists', listId, 'giftStates', giftId), {
      status: 'purchased',
      purchasedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  async markReserved(listId: string, giftId: string): Promise<void> {
    await runTransaction(this.db, async (transaction) => {
      const stateRef = doc(this.db, 'lists', listId, 'giftStates', giftId);
      const snap = await transaction.get(stateRef);
      if (!snap.exists()) throw new Error('Nie znaleziono stanu prezentu.');
      if (snap.data()['status'] !== 'purchased') {
        throw new Error('Ten prezent nie jest oznaczony jako kupiony.');
      }
      transaction.update(stateRef, {
        status: 'reserved',
        purchasedAt: null,
        updatedAt: serverTimestamp(),
      });
    });
  }

  async addAllowedUser(email: string, displayName: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    await setDoc(doc(this.db, 'allowedUsers', normalized), {
      email: normalized,
      displayName: displayName.trim() || null,
      active: true,
      createdAt: serverTimestamp(),
    });
  }

  async removeAllowedUser(email: string): Promise<void> {
    await updateDoc(doc(this.db, 'allowedUsers', email.trim().toLowerCase()), {
      active: false,
    });
  }

  async allowedUsers(): Promise<{ id: string; email: string; displayName: string | null; active: boolean }[]> {
    const snap = await getDocs(collection(this.db, 'allowedUsers'));
    return snap.docs.map((item) => ({
      id: item.id,
      email: item.data()['email'] as string,
      displayName: (item.data()['displayName'] as string | null) ?? null,
      active: item.data()['active'] as boolean,
    }));
  }

  async setAdmin(uid: string, email: string): Promise<void> {
    await setDoc(doc(this.db, 'admins', uid), {
      email: email.toLowerCase(),
      createdAt: serverTimestamp(),
    });
  }
}
