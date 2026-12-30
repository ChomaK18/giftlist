import { Timestamp } from 'firebase/firestore';

export interface GiftList {
  id: string;
  name: string;
  description: string;
  sortOrder?: number;
  adminIds: string[];
  participantIds: string[];
  obdarowanyUserId: string | null;
  hideGiftStatus: boolean;
  archived?: boolean;
  archivedAt?: Timestamp | null;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Gift {
  id: string;
  name: string;
  description: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  createdBy: string;
}

export type GiftStatus = 'free' | 'reserved' | 'purchased';

export interface GiftState {
  id: string;
  status: GiftStatus;
  reservedByUid: string | null;
  reservedByName: string | null;
  reservedAt: Timestamp | null;
  purchasedAt: Timestamp | null;
  updatedAt?: Timestamp;
}

export interface AllowedUser {
  email: string;
  displayName: string | null;
  active: boolean;
  createdAt: Timestamp;
}
