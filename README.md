# Wspólna lista prezentów

Mobilna PWA zbudowana w Angularze 22, Firebase Authentication i Firestore. Dostęp jest ograniczony do adresów dodanych przez administratora. Bez Cloud Functions.

## Wymagania

- Node.js 24
- konto Google/Firebase
- GitHub Pages

## Konfiguracja Firebase krok po kroku

1. Otwórz https://console.firebase.google.com/ i utwórz projekt.
2. W sekcji **Spark plan** potwierdź darmowy plan projektu.
3. W **Authentication > Sign-in method** włącz **Google** i ustaw nazwę oraz adres e-mail wsparcia.
4. W **Authentication > Settings > Authorized domains** dodaj domenę GitHub Pages:
   `NAZWA-UZYTKOWNIKA.github.io`.
5. W **Firestore Database** utwórz bazę w trybie produkcyjnym i wybierz region.
6. W **Project settings > Your apps** dodaj aplikację webową. Skopiuj konfigurację `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId` i `appId`.
7. Wklej konfigurację do:
   - `src/environments/environment.ts`
   - `src/environments/environment.production.ts`
8. Zaloguj się do Firebase CLI:

   ```bash
   npx firebase login
   npx firebase use --add
   ```

9. Wdróż Security Rules:

   ```bash
   npx firebase deploy --only firestore:rules
   ```

## Jednorazowe nadanie uprawnień administratora

Pierwszego administratora należy utworzyć ręcznie w Firestore Console:

1. Uruchom aplikację i zaloguj się przez Google.
2. Skopiuj UID użytkownika z Firebase **Authentication**.
3. Utwórz dokument:

   ```text
   Collection: admins
   Document ID: UID użytkownika
   Fields:
     email: twoj-adres@domena.pl (string)
     createdAt: znacznik czasu (timestamp)
   ```

4. Dodaj swój adres do `allowedUsers`:

   ```text
   Collection: allowedUsers
   Document ID: dokładny, mały adres e-mail, np. twoj-adres@domena.pl
   Fields:
     email: ten sam adres (string)
     displayName: Twoje imię (string)
     active: true (boolean)
     createdAt: znacznik czasu (timestamp)
   ```

Po odświeżeniu strony panel administratora będzie dostępny pod hashem `#/admin`.

## Uruchomienie lokalne

```bash
npm install
npm start
```

Do lokalnego testowania Emulator Suite i reguł:

```bash
npx firebase emulators:start --only firestore
npm run test:rules
```

Testy możesz uruchomić razem z emulatorami jednym poleceniem:

```bash
npm run test:rules
```

## GitHub Pages

1. Zmień nazwę projektu repozytorium, jeżeli GitHub nie używa nazwy `giftlist`.
2. W repozytorium otwórz **Settings > Pages**.
3. W sekcji **Build and deployment** wybierz źródło **GitHub Actions**.
4. Zrób push do gałęzi `main`.
5. Workflow `.github/workflows/deploy.yml` pobierze zależności, zbuduje produkcję z `base-href` równym nazwie repozytorium i opublikuje PWA.
6. Routing korzysta z haszów, więc adresy typu `#/admin` działają bez konfiguracji rewrite na GitHub Pages.

## Model danych

```text
allowedUsers/{normalizedEmail}
admins/{uid}
lists/{listId}
lists/{listId}/gifts/{giftId}
lists/{listId}/giftStates/{giftId}
```

Główne pola dokumentów są opisane w `src/app/core/models.ts`.

### Tworzenie początkowej listy

Po zalogowaniu jako globalny administrator przejdź do `#/admin` i utwórz pierwszą listę. W tym samym panelu można:

- dodawać i edytować prezenty;
- usuwać prezenty i ich stany;
- przypisywać `obdarowanyUserId`;
- włączać ukrywanie statusów;
- dodawać i wyłączać dozwolone adresy e-mail.

## Zachowanie statusów

Rezerwacja jest wykonywana transakcją Firestore:

1. odczyt bieżącego stanu,
2. sprawdzenie, że status to `free`,
3. ustawienie `reserved` i UID autora,
4. ponowna walidacja przez Firestore Rules.

Rezerwację może cofnąć jej autor lub administrator. Kupienie oznacza własna rezerwacja lub administrator.
