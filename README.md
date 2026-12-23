# Unser Städtetrip

Web-App, mit der sechs Freunde einen Städtetrip 2027 planen: Städte und Wochenenden abstimmen, Interessen anklicken, Vorschläge sammeln und daraus automatisch einen möglichen Zeitplan (Beta) bekommen.

Die App läuft als Cloudflare Worker, die Daten liegen in einer Cloudflare-D1-Datenbank. Sie bleiben dort erhalten, auch wenn eine neue Version veröffentlicht wird. Für eine Gruppe dieser Größe sollte der kostenlose Tarif reichen.

## Einmalig einrichten

1. **Konto anlegen:** Auf [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) registrieren.
2. **Datenbank anlegen:** Im Dashboard „D1 SQL database“ öffnen, „Create Database“ wählen und sie `staedtetrip` nennen.
3. **Datenbank eintragen:** Die Database ID in [`wrangler.jsonc`](wrangler.jsonc) bei `database_id` anstelle der Nullen eintragen und nach `main` bringen. Die ID ist kein Geheimnis. Tabellen legt die App beim ersten Aufruf selbst an.
4. **Repo verbinden:** Unter „Workers & Pages“ auf „Create application“ und „GitHub“ gehen, dieses Repo auswählen und einstellen:
   - Name: `staedtetrip-web-app` (muss mit `name` in `wrangler.jsonc` übereinstimmen)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
5. **Geheimnisse setzen:** Beim Worker unter „Settings“, „Variables and Secrets“ zwei Einträge vom Typ „Secret“ anlegen und veröffentlichen:
   - `ADMIN_PASSWORD`: dein Admin-Passwort, mindestens 12 Zeichen
   - `PIN_SECRET`: eine zufällige Zeichenfolge, mindestens 32 Zeichen, zum Beispiel aus dem Passwortmanager

Danach ist die App unter der `workers.dev`-Adresse erreichbar, die Cloudflare beim Worker anzeigt. Jeder neue Stand auf `main` wird automatisch veröffentlicht. Solange die Geheimnisse fehlen, ist kein Login möglich.

Falls das Veröffentlichen mit einem Berechtigungsfehler zu D1 abbricht: Beim Worker unter „Settings“, „Build“ ein eigenes API-Token hinterlegen, das zusätzlich „D1: Edit“ enthält.

## PINs verteilen

1. `/admin` hinter der App-Adresse öffnen und mit dem Admin-Passwort anmelden.
2. Für jede Person eine PIN erzeugen und mit „Nachricht kopieren“ einzeln verschicken, nicht in der Gruppe.

Die PIN ist nur zu sehen, bis die Seite neu geladen wird. Hat jemand sie vergessen, erzeugst du eine neue. Damit wird die Person auf allen Geräten abgemeldet und eine Sperre aufgehoben.

## Gut zu wissen

- PINs werden nur gehasht gespeichert. Nach fünf Fehlversuchen ist der Login der Person 15 Minuten gesperrt, danach jeweils doppelt so lange (höchstens 16 Stunden).
- Wird `PIN_SECRET` geändert, sind alle PINs ungültig und müssen neu erzeugt werden.
- Wer die Adresse kennt, sieht auf der Login-Seite die Namen der Gruppe, aber keine Stimmen oder Vorschläge.
- Personen, Zeitraum, Interessen und Limits stehen in [`shared/trip.ts`](shared/trip.ts).

## Lokal entwickeln

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run dev
```

`npm test` startet die Tests, `npm run typecheck` prüft die Typen. `.dev.vars` ist nur für den eigenen Rechner und wird nicht eingecheckt.
