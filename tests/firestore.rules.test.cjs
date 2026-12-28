const fs = require('node:fs');
const assert = require('node:assert/strict');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
} = require('firebase/firestore');

describe('Firestore security rules', function () {
  this.timeout(30000);
  let testEnv;

  before(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-giftlist',
      firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'allowedUsers', 'admin@example.com'), {
        email: 'admin@example.com', displayName: 'Admin', active: true,
      });
      await setDoc(doc(db, 'allowedUsers', 'user@example.com'), {
        email: 'user@example.com', displayName: 'User', active: true,
      });
      await setDoc(doc(db, 'allowedUsers', 'gift@example.com'), {
        email: 'gift@example.com', displayName: 'Obdarowany', active: true,
      });
      await setDoc(doc(db, 'allowedUsers', 'second@example.com'), {
        email: 'second@example.com', displayName: 'Second', active: true,
      });
      await setDoc(doc(db, 'admins', 'admin'), { email: 'admin@example.com' });
      await setDoc(doc(db, 'lists', 'main'), {
        name: 'Lista', description: '',
        adminIds: ['admin'], participantIds: ['user', 'other'], obdarowanyUserId: 'gift',
        hideGiftStatus: true, createdBy: 'admin',
      });
      await setDoc(doc(db, 'lists', 'main', 'gifts', 'gift1'), {
        name: 'Kubek', description: 'Czerwony',
      });
      await setDoc(doc(db, 'lists', 'main', 'giftStates', 'gift1'), {
        status: 'free', reservedByUid: null, reservedByName: null,
        reservedAt: null, purchasedAt: null,
      });
    });
  });

  it('blocks users outside the allowlist', async () => {
    const db = testEnv.authenticatedContext('outsider', { email: 'outsider@example.com' }).firestore();
    await assertFails(getDoc(doc(db, 'lists', 'main')));
  });

  it('allows a participant to read a list and gift metadata', async () => {
    const db = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertSucceeds(getDoc(doc(db, 'lists', 'main')));
    await assertSucceeds(getDoc(doc(db, 'lists', 'main', 'gifts', 'gift1')));
  });

  it('allows one participant to reserve and a second reservation to remain unavailable', async () => {
    const db = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertSucceeds(runTransaction(db, async (transaction) => {
      const ref = doc(db, 'lists', 'main', 'giftStates', 'gift1');
      const snap = await transaction.get(ref);
      assert.equal(snap.data().status, 'free');
      transaction.update(ref, {
        status: 'reserved',
        reservedByUid: 'user',
        reservedByName: 'User',
      });
    }));

    const db2 = testEnv.authenticatedContext('other', { email: 'user@example.com' }).firestore();
    await assertFails(runTransaction(db2, async (transaction) => {
      const ref = doc(db2, 'lists', 'main', 'giftStates', 'gift1');
      transaction.update(ref, {
        status: 'reserved',
        reservedByUid: 'other',
        reservedByName: 'Other',
      });
    }));
  });

  it('allows the reservation owner to cancel but not another participant', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'lists', 'main', 'giftStates', 'gift1'), {
        status: 'reserved', reservedByUid: 'user', reservedByName: 'User',
      });
    });
    const owner = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertSucceeds(updateDoc(doc(owner, 'lists', 'main', 'giftStates', 'gift1'), {
      status: 'free', reservedByUid: null, reservedByName: null,
    }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'lists', 'main', 'giftStates', 'gift1'), {
        status: 'reserved', reservedByUid: 'user', reservedByName: 'User',
      });
    });
    const outsider = testEnv.authenticatedContext('other', { email: 'other@example.com' }).firestore();
    await assertFails(updateDoc(doc(outsider, 'lists', 'main', 'giftStates', 'gift1'), {
      status: 'free', reservedByUid: null, reservedByName: null,
    }));
  });

  it('hides gift states from the recipient', async () => {
    const db = testEnv.authenticatedContext('gift', { email: 'gift@example.com' }).firestore();
    await assertFails(getDoc(doc(db, 'lists', 'main', 'giftStates', 'gift1')));
  });

  it('blocks gift edits by a participant', async () => {
    const db = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(db, 'lists', 'main', 'gifts', 'gift2'), {
      name: 'Nowy', description: 'Dodany przez uczestnika',
    }));
    await assertSucceeds(setDoc(doc(db, 'lists', 'main', 'giftStates', 'gift2'), {
      status: 'free', reservedByUid: null, reservedByName: null,
    }));
    await assertFails(updateDoc(doc(db, 'lists', 'main', 'gifts', 'gift1'), { name: 'Zmieniony' }));
    await assertFails(deleteDoc(doc(db, 'lists', 'main', 'gifts', 'gift1')));
  });

  it('allows any active allowed user to add gifts', async () => {
    const db = testEnv.authenticatedContext('second', { email: 'second@example.com' }).firestore();
    await assertSucceeds(setDoc(doc(db, 'lists', 'main', 'gifts', 'gift2'), {
      name: 'Nowy', description: 'Dodany przez nowego użytkownika',
    }));
    await assertSucceeds(setDoc(doc(db, 'lists', 'main', 'giftStates', 'gift2'), {
      status: 'free', reservedByUid: null, reservedByName: null,
    }));
  });

  it('allows an admin to edit a gift and clear another reservation', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'lists', 'main', 'giftStates', 'gift1'), {
        status: 'reserved', reservedByUid: 'user', reservedByName: 'User',
      });
    });
    const db = testEnv.authenticatedContext('admin', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(updateDoc(doc(db, 'lists', 'main', 'gifts', 'gift1'), { name: 'Zmieniony' }));
    await assertSucceeds(updateDoc(doc(db, 'lists', 'main', 'giftStates', 'gift1'), {
      status: 'free', reservedByUid: null, reservedByName: null,
    }));
  });

  it('allows the reservation owner to undo a purchase', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), 'lists', 'main', 'giftStates', 'gift1'), {
        status: 'purchased', reservedByUid: 'user', reservedByName: 'User',
      });
    });
    const db = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertSucceeds(updateDoc(doc(db, 'lists', 'main', 'giftStates', 'gift1'), {
      status: 'reserved', reservedByUid: 'user', reservedByName: 'User',
    }));
  });

  it('allows only an admin to delete a list', async () => {
    const participant = testEnv.authenticatedContext('user', { email: 'user@example.com' }).firestore();
    await assertFails(deleteDoc(doc(participant, 'lists', 'main')));

    const admin = testEnv.authenticatedContext('admin', { email: 'admin@example.com' }).firestore();
    await assertSucceeds(deleteDoc(doc(admin, 'lists', 'main')));
  });
});
