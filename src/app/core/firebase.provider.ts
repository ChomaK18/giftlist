import { EnvironmentProviders, InjectionToken, Provider } from '@angular/core';
import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';

export const FIREBASE_APP = new InjectionToken<FirebaseApp>('FIREBASE_APP');
export const FIREBASE_AUTH = new InjectionToken<Auth>('FIREBASE_AUTH');
export const FIREBASE_DB = new InjectionToken<Firestore>('FIREBASE_DB');

export function provideFirebase(): (Provider | EnvironmentProviders)[] {
  const app = initializeApp(environment.firebase);
  return [
    { provide: FIREBASE_APP, useValue: app },
    { provide: FIREBASE_AUTH, useFactory: () => getAuth(app) },
    { provide: FIREBASE_DB, useFactory: () => getFirestore(app) },
  ];
}
