# Unser Städtetrip

Web-App, mit der sechs Freunde einen Städtetrip 2027 planen: Städte und Wochenenden abstimmen, Interessen anklicken, Vorschläge sammeln und daraus automatisch einen möglichen Zeitplan (Beta) bekommen.

- **Oberfläche:** React-App auf GitHub Pages, veröffentlicht bei jedem neuen Stand auf `main`
- **Daten und Login:** Supabase mit einer Datenbank und der Edge Function `api`. Nur diese Function kommt an die Daten, sie prüft PINs, Sperren und Admin-Rechte.

## Einmalig einrichten

1. **Supabase-Projekt anlegen:** Auf [supabase.com/dashboard](https://supabase.com/dashboard) ein Projekt erstellen, am besten in der Region Frankfurt.
2. **GitHub mit Supabase verbinden:** In den Projekteinstellungen unter „Integrations“ GitHub freigeben, dieses Repo wählen, als Working directory `.` und als Produktionszweig `main` eintragen und „Deploy to production“ einschalten. Danach landen Tabellen und Edge Function bei jedem neuen Stand auf `main` automatisch in Supabase.
3. **Geheimnisse setzen:** In Supabase unter „Edge Functions“, „Secrets“ zwei Einträge anlegen:
   - `ADMIN_PASSWORD`: dein Admin-Passwort, mindestens 12 Zeichen
   - `PIN_SECRET`: eine zufällige Zeichenfolge, mindestens 32 Zeichen, zum Beispiel aus dem Passwortmanager
4. **Projektadresse eintragen:** In [`.env`](.env) bei `VITE_SUPABASE_URL` die Adresse des Projekts eintragen, zum Beispiel `https://abcdefgh.supabase.co`. Sie ist kein Geheimnis.
5. **GitHub Pages einschalten:** Im Repo unter „Settings“, „General“ den Default branch auf `main` stellen und unter „Settings“, „Pages“ als Source „GitHub Actions“ wählen. Mit einem kostenlosen GitHub-Konto geht Pages nur, wenn das Repo öffentlich ist.

Die App liegt danach unter der Adresse, die GitHub unter „Settings“, „Pages“ anzeigt.

Klappt Schritt 2 nicht, geht es auch vom eigenen Rechner:

```sh
npx supabase login
npx supabase link --project-ref <Projekt-ID>
npx supabase db push
npx supabase functions deploy api
```

## PINs verteilen

1. An die App-Adresse `#admin` anhängen und mit dem Admin-Passwort anmelden.
2. Für jede Person eine PIN erzeugen und mit „Nachricht kopieren“ einzeln verschicken, nicht in der Gruppe.

Die PIN ist nur zu sehen, bis die Seite neu geladen wird. Hat jemand sie vergessen, erzeugst du eine neue. Damit wird die Person auf allen Geräten abgemeldet und eine Sperre aufgehoben.

## Gut zu wissen

- **Pause im kostenlosen Tarif:** Supabase hält kostenlose Projekte nach etwa sieben Tagen mit wenig Aktivität an und schickt vorher eine E-Mail. Die Daten bleiben erhalten, im Dashboard startet „Resume project“ das Projekt wieder.
- PINs werden nur gehasht gespeichert. Nach fünf Fehlversuchen ist der Login der Person 15 Minuten gesperrt, danach jeweils doppelt so lange (höchstens 16 Stunden).
- Wird `PIN_SECRET` geändert, sind alle PINs ungültig und müssen neu erzeugt werden.
- Wer die Adresse kennt, sieht auf der Login-Seite die Namen der Gruppe, aber keine Stimmen oder Vorschläge.
- Die Fotos von Wien und Barcelona kommen von Unsplash. Zu einer vorgeschlagenen Stadt sucht die App das Titelbild ihres Wikipedia-Artikels, zu einem Link dessen Vorschaubild. Der Browser lädt die Bilder direkt von diesen Seiten.
- Personen, Zeitraum, Interessen und Limits stehen in [`supabase/functions/_shared/trip.ts`](supabase/functions/_shared/trip.ts).

## Lokal entwickeln

```sh
npm ci
npm test        # Server und Zeitplan gegen eine Postgres-Datenbank im Speicher
npm run dev     # Oberfläche; die Adresse aus .env lässt sich in .env.local überschreiben
```

Mit Docker startet `npx supabase start` ein lokales Supabase. Die beiden Geheimnisse gehören dafür in `supabase/functions/.env`, diese Datei wird nicht eingecheckt.
