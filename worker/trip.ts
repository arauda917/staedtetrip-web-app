import type { Idea, TripState } from '../shared/api';
import { CATEGORIES, INTERESTS, MAX_CITY_VOTES, MAX_IDEAS, WEEKENDS } from '../shared/trip';
import { HttpError } from './http';

type Body = Record<string, unknown>;

export async function loadState(db: D1Database, me: string): Promise<TripState> {
  const [cities, cityVotes, dates, interests, ideas] = await db.batch<any>([
    db.prepare('SELECT id, name, proposed_by AS proposedBy FROM cities ORDER BY id'),
    db.prepare('SELECT city_id AS key, person_id AS person FROM city_votes'),
    db.prepare('SELECT weekend AS key, person_id AS person FROM date_votes'),
    db.prepare('SELECT interest AS key, person_id AS person FROM interest_votes'),
    db.prepare('SELECT id, title, url, category, city_id AS city, person_id AS by FROM ideas ORDER BY id DESC'),
  ]);
  const votes = group(cityVotes.results);
  return {
    me,
    cities: cities.results.map((city: { id: number; name: string; proposedBy: string | null }) => ({ ...city, votes: votes[city.id] ?? [] })),
    dates: group(dates.results),
    interests: group(interests.results),
    ideas: ideas.results as Idea[],
  };
}

function group(rows: { key: string | number; person: string }[]): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const { key, person } of rows) (result[key] ??= []).push(person);
  return result;
}

export async function voteCity(db: D1Database, me: string, body: Body) {
  const city = id(body.city);
  if (!flag(body.on)) {
    await db.prepare('DELETE FROM city_votes WHERE city_id = ? AND person_id = ?').bind(city, me).run();
    return;
  }
  if (!(await db.prepare('SELECT 1 FROM cities WHERE id = ?').bind(city).first())) throw new HttpError(404, 'Diese Stadt steht nicht mehr zur Wahl.');
  // Grenze und Eintrag in einer Anweisung, damit zwei schnelle Klicks sie nicht überschreiten.
  await db
    .prepare(
      `INSERT INTO city_votes (city_id, person_id)
       SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM city_votes WHERE person_id = ?2) < ?3
       ON CONFLICT DO NOTHING`,
    )
    .bind(city, me, MAX_CITY_VOTES)
    .run();
  if (!(await db.prepare('SELECT 1 FROM city_votes WHERE city_id = ? AND person_id = ?').bind(city, me).first())) {
    throw new HttpError(409, 'Du hast deine beiden Stimmen schon vergeben.');
  }
}

export async function proposeCity(db: D1Database, me: string, body: Body) {
  const name = line(body.name, 40, 'Schreib zuerst den Namen der Stadt.');
  const key = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const taken = await db
    .prepare('SELECT name, proposed_by = ?2 AS mine FROM cities WHERE name_key = ?1 OR proposed_by = ?2 ORDER BY mine DESC')
    .bind(key, me)
    .first<{ name: string; mine: number | null }>();
  if (taken?.mine) throw new HttpError(409, `Du hast schon ${taken.name} vorgeschlagen.`);
  if (taken) throw new HttpError(409, `${taken.name} steht schon zur Wahl.`);
  const result = await db.prepare('INSERT INTO cities (name, name_key, proposed_by) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(name, key, me).run();
  if (!result.meta.changes) throw new HttpError(409, 'Die Stadt konnte nicht vorgeschlagen werden. Lade die Seite neu.');
}

export async function withdrawCity(db: D1Database, me: string) {
  const mine = await db.prepare('SELECT id, name FROM cities WHERE proposed_by = ?').bind(me).first<{ id: number; name: string }>();
  if (!mine) return;
  const result = await db
    .prepare('DELETE FROM cities WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM ideas WHERE city_id = ?1)')
    .bind(mine.id)
    .run();
  if (!result.meta.changes) throw new HttpError(409, `Für ${mine.name} gibt es schon Aktivitäten. Die müssten zuerst gelöscht werden.`);
}

export async function voteDate(db: D1Database, me: string, body: Body) {
  if (!WEEKENDS.some((w) => w.id === body.weekend)) throw new HttpError(400, 'Dieses Wochenende gibt es nicht.');
  await toggle(db, 'date_votes', 'weekend', body.weekend as string, me, flag(body.on));
}

export async function voteInterest(db: D1Database, me: string, body: Body) {
  if (!INTERESTS.some((i) => i.id === body.interest)) throw new HttpError(400, 'Dieses Interesse gibt es nicht.');
  await toggle(db, 'interest_votes', 'interest', body.interest as string, me, flag(body.on));
}

async function toggle(db: D1Database, table: 'date_votes' | 'interest_votes', column: 'weekend' | 'interest', key: string, me: string, on: boolean) {
  const sql = on
    ? `INSERT INTO ${table} (${column}, person_id) VALUES (?, ?) ON CONFLICT DO NOTHING`
    : `DELETE FROM ${table} WHERE ${column} = ? AND person_id = ?`;
  await db.prepare(sql).bind(key, me).run();
}

export async function addIdea(db: D1Database, me: string, body: Body) {
  const url = webLink(body.url);
  const title = line(body.title, 80, 'Gib dem Vorschlag noch einen kurzen Namen.');
  if (typeof body.category !== 'string' || !Object.hasOwn(CATEGORIES, body.category)) throw new HttpError(400, 'Wähl eine Kategorie aus.');
  const city = id(body.city);
  if (!(await db.prepare('SELECT 1 FROM cities WHERE id = ?').bind(city).first())) throw new HttpError(404, 'Diese Stadt steht nicht mehr zur Wahl.');
  const result = await db
    .prepare(
      `INSERT INTO ideas (title, url, category, city_id, person_id)
       SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM ideas WHERE person_id = ?5) < ?6`,
    )
    .bind(title, url, body.category, city, me, MAX_IDEAS)
    .run();
  if (!result.meta.changes) throw new HttpError(409, `Du hast schon ${MAX_IDEAS} Vorschläge eingebracht. Lösch zuerst einen davon.`);
}

export async function removeIdea(db: D1Database, me: string, idea: number) {
  await db.prepare('DELETE FROM ideas WHERE id = ? AND person_id = ?').bind(idea, me).run();
}

function id(value: unknown): number {
  if (!Number.isSafeInteger(value)) throw new HttpError(400, 'Die Anfrage ist ungültig.');
  return value as number;
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new HttpError(400, 'Die Anfrage ist ungültig.');
  return value;
}

function line(value: unknown, max: number, missing: string): string {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (!text) throw new HttpError(400, missing);
  if (text.length > max) throw new HttpError(400, `Bitte höchstens ${max} Zeichen.`);
  return text;
}

/** Nur http und https, damit niemand über einen Link Code einschleusen kann. */
function webLink(value: unknown): string {
  const message = 'Füge einen vollständigen Link ein, der mit https:// beginnt.';
  if (typeof value !== 'string' || value.length > 2_000) throw new HttpError(400, message);
  try {
    const url = new URL(value.trim());
    if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')) return url.href;
  } catch {
    // fällt unten in dieselbe Meldung
  }
  throw new HttpError(400, message);
}
