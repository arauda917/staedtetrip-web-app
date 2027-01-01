import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TripState } from '../supabase/functions/_shared/api.ts';
import { PEOPLE } from '../supabase/functions/_shared/trip.ts';
import { handle } from '../supabase/functions/api/app.ts';
import type { Database } from '../supabase/functions/api/db.ts';

const pg = new PGlite();
const db: Database = {
  query: async (text, params) => (await pg.query(text, params)).rows as never,
  transaction: (work) => pg.transaction((tx) => work({ query: async (text, params) => (await tx.query(text, params)).rows as never })),
};
/** Antworten fremder Seiten; ohne Eintrag ist die Seite nicht erreichbar. */
let web: Record<string, () => Response> = {};
const env = {
  db,
  adminPassword: 'test-admin-passwort',
  pinSecret: 'test-geheimnis-mit-mehr-als-32-zeichen',
  fetch: (async (input: string) => {
    const hit = Object.entries(web).find(([start]) => input.startsWith(start));
    if (!hit) throw new TypeError('nicht erreichbar');
    return hit[1]();
  }) as typeof fetch,
};

async function call(method: string, path: string, body?: unknown, token = '', extra: Partial<typeof env> = {}) {
  const response = await handle(
    new Request('https://trip.example' + path, { method, headers: { 'X-Sitzung': token }, body: body === undefined ? undefined : JSON.stringify(body) }),
    { ...env, ...extra },
  );
  return { status: response.status, data: (await response.json()) as any };
}

let admin = '';
async function newPin(person: string): Promise<string> {
  return (await call('POST', '/api/admin/pin', { person }, admin)).data.pin;
}
async function enter(person: string): Promise<string> {
  const login = await call('POST', '/api/login', { person, pin: await newPin(person) });
  expect(login.status).toBe(200);
  return login.data.token;
}
const wrongPin = (pin: string) => (pin === '5678' ? '8765' : '5678');

beforeAll(async () => {
  for (const file of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
});

beforeEach(async () => {
  vi.useRealTimers();
  web = {};
  await pg.exec(`TRUNCATE trip.ideas, trip.city_votes, trip.date_votes, trip.interest_votes, trip.sessions, trip.login_guard;
    DELETE FROM trip.cities WHERE proposed_by IS NOT NULL;
    UPDATE trip.people SET pin_hash = NULL;`);
  admin = (await call('POST', '/api/admin/login', { password: 'test-admin-passwort' })).data.token;
});

describe('Datenbank', () => {
  it('kennt dieselben Personen wie die App', async () => {
    const rows = await db.query<{ id: string }>('SELECT id FROM trip.people');
    expect(rows.map((r) => r.id).sort()).toEqual(PEOPLE.map((p) => p.id).sort());
  });

  it('sperrt fremde Rollen aus', async () => {
    await pg.exec('CREATE ROLE anon');
    await expect(pg.transaction(async (tx) => {
      await tx.exec('SET LOCAL ROLE anon');
      await tx.query('SELECT * FROM trip.people');
    })).rejects.toThrow(/permission denied/);
    const open = await db.query("SELECT relname FROM pg_class WHERE relnamespace = 'trip'::regnamespace AND relkind = 'r' AND NOT relrowsecurity");
    expect(open).toEqual([]);
  });

  it('startet ohne sichere Geheimnisse nicht', async () => {
    expect((await call('POST', '/api/admin/login', { password: '' }, '', { adminPassword: '' })).status).toBe(503);
  });
});

describe('Anmeldung', () => {
  it('zeigt ohne Anmeldung nichts', async () => {
    expect((await call('GET', '/api/state')).status).toBe(401);
    expect((await call('PUT', '/api/dates', { weekend: '2027-06-10', on: true })).status).toBe(401);
  });

  it('lässt nur mit der richtigen PIN der richtigen Person hinein', async () => {
    const pin = await newPin('paul');
    expect(pin).toMatch(/^\d{4}$/);
    expect((await call('POST', '/api/login', { person: 'paul', pin: wrongPin(pin) })).status).toBe(401);
    expect((await call('POST', '/api/login', { person: 'lars', pin })).status).toBe(403);
    const login = await call('POST', '/api/login', { person: 'paul', pin });
    expect(login.data.data.me).toBe('paul');
    expect(await db.query('SELECT 1 FROM trip.sessions WHERE token_hash = $1', [login.data.token])).toEqual([]);
  });

  it('speichert keine PIN im Klartext', async () => {
    const pin = await newPin('paul');
    const row = (await db.query<{ pin_hash: string }>("SELECT pin_hash FROM trip.people WHERE id = 'paul'"))[0];
    expect(row.pin_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.pin_hash).not.toContain(pin);
  });

  it('sperrt nach fünf Fehlversuchen, auch für die richtige PIN, und verlängert die Sperre', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const pin = await newPin('paul');
    const fail = () => call('POST', '/api/login', { person: 'paul', pin: wrongPin(pin) });
    for (let i = 0; i < 4; i++) expect((await fail()).status).toBe(401);
    expect((await fail()).data.error).toContain('15 Minuten');
    expect((await call('POST', '/api/login', { person: 'paul', pin })).status).toBe(429);

    vi.setSystemTime(Date.now() + 15 * 60_000 + 1);
    for (let i = 0; i < 4; i++) expect((await fail()).status).toBe(401);
    expect((await fail()).data.error).toContain('30 Minuten');

    vi.setSystemTime(Date.now() + 30 * 60_000 + 1);
    expect((await call('POST', '/api/login', { person: 'paul', pin })).status).toBe(200);
  });

  it('lässt sich nicht durch gleichzeitige Versuche umgehen', async () => {
    const pin = await newPin('paul');
    const results = await Promise.all(Array.from({ length: 20 }, () => call('POST', '/api/login', { person: 'paul', pin: wrongPin(pin) })));
    expect(results.filter((r) => r.status === 401)).toHaveLength(4);
    expect(results.filter((r) => r.status === 429)).toHaveLength(16);
  });

  it('meldet mit einer neuen PIN alte Geräte ab und hebt die Sperre auf', async () => {
    const token = await enter('paul');
    for (let i = 0; i < 5; i++) await call('POST', '/api/login', { person: 'paul', pin: '0000' });
    const pin = await newPin('paul');
    expect((await call('GET', '/api/state', undefined, token)).status).toBe(401);
    expect((await call('POST', '/api/login', { person: 'paul', pin })).status).toBe(200);
  });

  it('beendet die Sitzung beim Abmelden', async () => {
    const token = await enter('paul');
    await call('POST', '/api/logout', undefined, token);
    expect((await call('GET', '/api/state', undefined, token)).status).toBe(401);
  });
});

describe('Admin', () => {
  it('ist nur mit Passwort erreichbar, nicht mit einer normalen Sitzung', async () => {
    const paul = await enter('paul');
    expect((await call('GET', '/api/admin/people', undefined, paul)).status).toBe(401);
    expect((await call('POST', '/api/admin/pin', { person: 'lars' }, paul)).status).toBe(401);
    expect((await call('POST', '/api/admin/login', { password: 'falsch' })).status).toBe(401);
  });

  it('zeigt Sperren und hebt sie auf', async () => {
    const pin = await newPin('paul');
    for (let i = 0; i < 5; i++) await call('POST', '/api/login', { person: 'paul', pin: wrongPin(pin) });
    const paul = (people: any[]) => people.find((p) => p.id === 'paul');
    expect(paul((await call('GET', '/api/admin/people', undefined, admin)).data).lockedUntil).toBeGreaterThan(Date.now());
    expect(paul((await call('POST', '/api/admin/unlock', { person: 'paul' }, admin)).data.people).lockedUntil).toBe(0);
    expect((await call('POST', '/api/login', { person: 'paul', pin })).status).toBe(200);
  });
});

describe('Planung', () => {
  const city = (state: TripState, name: string) => state.cities.find((c) => c.name === name)!;

  it('erlaubt genau zwei Städte-Stimmen, auch bei gleichzeitigen Klicks', async () => {
    const paul = await enter('paul');
    const { data } = await call('POST', '/api/cities', { name: 'Lissabon' }, paul);
    const results = await Promise.all(data.cities.map((c: any) => call('PUT', '/api/city-votes', { city: c.id, on: true }, paul)));
    expect(results.map((r: any) => r.status).sort()).toEqual([200, 200, 409]);
    const state: TripState = (await call('GET', '/api/state', undefined, paul)).data;
    expect(state.cities.flatMap((c) => c.votes)).toHaveLength(2);
  });

  it('zählt eine doppelte Stimme nur einmal und nimmt sie wieder zurück', async () => {
    const paul = await enter('paul');
    const wien = city((await call('GET', '/api/state', undefined, paul)).data, 'Wien').id;
    await call('PUT', '/api/city-votes', { city: wien, on: true }, paul);
    expect(city((await call('PUT', '/api/city-votes', { city: wien, on: true }, paul)).data, 'Wien').votes).toEqual(['paul']);
    expect(city((await call('PUT', '/api/city-votes', { city: wien, on: false }, paul)).data, 'Wien').votes).toEqual([]);
  });

  it('nimmt pro Person eine eigene Stadt an und keine doppelte', async () => {
    const paul = await enter('paul');
    const lars = await enter('lars');
    expect((await call('POST', '/api/cities', { name: ' wien ' }, paul)).data.error).toBe('Wien steht schon zur Wahl.');
    expect(city((await call('POST', '/api/cities', { name: 'Málaga' }, paul)).data, 'Málaga').proposedBy).toBe('paul');
    expect((await call('POST', '/api/cities', { name: 'Porto' }, paul)).data.error).toBe('Du hast schon Málaga vorgeschlagen.');
    expect((await call('POST', '/api/cities', { name: 'malaga' }, lars)).status).toBe(409);
  });

  it('zieht eine Stadt nur zurück, solange keine Aktivitäten daran hängen', async () => {
    const paul = await enter('paul');
    const lars = await enter('lars');
    const porto = city((await call('POST', '/api/cities', { name: 'Porto' }, paul)).data, 'Porto').id;
    await call('PUT', '/api/city-votes', { city: porto, on: true }, lars);
    const idea = { title: 'Portwein', url: 'https://example.com/', category: 'kneipe', city: porto };
    const ideaId = (await call('POST', '/api/ideas', idea, lars)).data.ideas[0].id;
    expect((await call('DELETE', '/api/cities', undefined, paul)).status).toBe(409);
    await call('DELETE', `/api/ideas/${ideaId}`, undefined, lars);
    const state: TripState = (await call('DELETE', '/api/cities', undefined, paul)).data;
    expect(state.cities.map((c) => c.name)).toEqual(['Wien', 'Barcelona']);
    expect(state.cities.flatMap((c) => c.votes)).toEqual([]);
  });

  it('teilt Termine und Interessen zwischen allen', async () => {
    const paul = await enter('paul');
    const lars = await enter('lars');
    await call('PUT', '/api/dates', { weekend: '2027-06-10', on: true }, paul);
    await call('PUT', '/api/interests', { interest: 'essen', on: true }, paul);
    const state: TripState = (await call('PUT', '/api/dates', { weekend: '2027-06-10', on: true }, lars)).data;
    expect(state.dates['2027-06-10'].sort()).toEqual(['lars', 'paul']);
    expect(state.interests.essen).toEqual(['paul']);
    expect((await call('PUT', '/api/dates', { weekend: '2027-06-11', on: true }, paul)).status).toBe(400);
  });

  it('begrenzt Aktivitäten auf fünf und löscht nur eigene', async () => {
    const paul = await enter('paul');
    const lars = await enter('lars');
    const idea = { title: 'Prater', url: 'https://maps.app.goo.gl/abc', category: 'draussen', city: 1 };
    const results = await Promise.all(Array.from({ length: 7 }, () => call('POST', '/api/ideas', idea, paul)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(5);
    const first = (await call('GET', '/api/state', undefined, paul)).data.ideas[0].id;
    expect((await call('DELETE', `/api/ideas/${first}`, undefined, lars)).data.ideas).toHaveLength(5);
    expect((await call('DELETE', `/api/ideas/${first}`, undefined, paul)).data.ideas).toHaveLength(4);
  });

  it('lehnt gefährliche oder kaputte Links ab', async () => {
    const paul = await enter('paul');
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'kein link', '', 'https://ohnepunkt']) {
      expect((await call('POST', '/api/ideas', { title: 'x', url, category: 'essen', city: 1 }, paul)).status).toBe(400);
    }
  });

  it('holt zu einer neuen Stadt ein Foto und zu einem Link das Vorschaubild', async () => {
    const paul = await enter('paul');
    web = {
      'https://de.wikipedia.org/w/api.php': () =>
        Response.json({ query: { pages: [{ pageimage: 'Lisboa.jpg', thumbnail: { source: 'https://upload.wikimedia.org/lisboa.jpg' } }] } }),
      'https://example.com/tram': () =>
        new Response('<meta content="/bild.jpg?a=1&amp;b=2" property="og:image">', { headers: { 'Content-Type': 'text/html' } }),
      'https://example.com/boese': () =>
        new Response('<meta property="og:image" content="javascript:alert(1)">', { headers: { 'Content-Type': 'text/html' } }),
    };
    const lissabon = city((await call('POST', '/api/cities', { name: 'Lissabon' }, paul)).data, 'Lissabon');
    expect(lissabon.photo).toEqual({ url: 'https://upload.wikimedia.org/lisboa.jpg', credit: 'Wikimedia Commons', link: 'https://commons.wikimedia.org/wiki/File:Lisboa.jpg' });
    const add = async (url: string) => (await call('POST', '/api/ideas', { title: 'x', url, category: 'essen', city: lissabon.id }, paul)).data.ideas[0].image;
    expect(await add('https://example.com/tram')).toBe('https://example.com/bild.jpg?a=1&b=2');
    expect(await add('https://example.com/boese')).toBeNull();
    expect(await add('https://example.com/offline')).toBeNull();
  });
});
