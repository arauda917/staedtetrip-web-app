import type { TripState } from '../_shared/api.ts';
import { CATEGORIES, INTERESTS, MAX_CITY_VOTES, MAX_IDEAS, WEEKENDS } from '../_shared/trip.ts';
import type { Env } from './auth.ts';
import { type Database, type Db, first } from './db.ts';
import { HttpError } from './http.ts';
import { cityPhoto, linkImage } from './photos.ts';

type Body = Record<string, unknown>;

export async function loadState(db: Db, me: string): Promise<TripState> {
  const row = await first<{ state: Omit<TripState, 'me'> }>(
    db,
    `SELECT json_build_object(
       'cities', COALESCE((SELECT json_agg(json_build_object(
           'id', c.id, 'name', c.name, 'proposedBy', c.proposed_by,
           'photo', CASE WHEN c.photo_url IS NOT NULL THEN json_build_object('url', c.photo_url, 'credit', c.photo_credit, 'link', c.photo_link) END,
           'votes', ARRAY(SELECT v.person_id FROM trip.city_votes v WHERE v.city_id = c.id ORDER BY v.person_id)
         ) ORDER BY c.id) FROM trip.cities c), '[]'),
       'dates', COALESCE((SELECT json_object_agg(d.weekend, d.people) FROM
         (SELECT weekend, json_agg(person_id ORDER BY person_id) AS people FROM trip.date_votes GROUP BY weekend) d), '{}'),
       'interests', COALESCE((SELECT json_object_agg(i.interest, i.people) FROM
         (SELECT interest, json_agg(person_id ORDER BY person_id) AS people FROM trip.interest_votes GROUP BY interest) i), '{}'),
       'ideas', COALESCE((SELECT json_agg(json_build_object(
           'id', a.id, 'title', a.title, 'url', a.url, 'image', a.image_url, 'category', a.category, 'city', a.city_id, 'by', a.person_id
         ) ORDER BY a.id DESC) FROM trip.ideas a), '[]')
     ) AS state`,
  );
  return { me, ...row!.state };
}

/** Änderungen derselben Person laufen nacheinander, damit schnelle Klicks keine Grenze überschreiten. */
const inTurn = <T>(db: Database, me: string, work: (tx: Db) => Promise<T>) =>
  db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM trip.people WHERE id = $1 FOR UPDATE', [me]);
    return work(tx);
  });

/** Sperrt die Stadt gegen gleichzeitiges Zurückziehen, bis die Änderung gespeichert ist. */
async function requireCity(tx: Db, city: number) {
  if (!(await first(tx, 'SELECT 1 FROM trip.cities WHERE id = $1 FOR KEY SHARE', [city]))) throw new HttpError(404, 'Diese Stadt steht nicht mehr zur Wahl.');
}

const count = async (tx: Db, table: 'city_votes' | 'ideas', me: string) =>
  (await first<{ n: number }>(tx, `SELECT COUNT(*)::int AS n FROM trip.${table} WHERE person_id = $1`, [me]))!.n;

export async function voteCity(db: Database, me: string, body: Body) {
  const city = id(body.city);
  const on = flag(body.on);
  await inTurn(db, me, async (tx) => {
    await tx.query('DELETE FROM trip.city_votes WHERE city_id = $1 AND person_id = $2', [city, me]);
    if (!on) return;
    await requireCity(tx, city);
    if ((await count(tx, 'city_votes', me)) >= MAX_CITY_VOTES) throw new HttpError(409, 'Du hast deine beiden Stimmen schon vergeben.');
    await tx.query('INSERT INTO trip.city_votes (city_id, person_id) VALUES ($1, $2)', [city, me]);
  });
}

export async function proposeCity({ db, fetch: get = fetch }: Env, me: string, body: Body) {
  const name = line(body.name, 40, 'Schreib zuerst den Namen der Stadt.');
  const key = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const taken = await first<{ name: string; mine: boolean | null }>(
    db,
    `SELECT name, proposed_by IS NOT DISTINCT FROM $2 AS mine FROM trip.cities
     WHERE name_key = $1 OR proposed_by = $2 ORDER BY mine DESC`,
    [key, me],
  );
  if (taken?.mine) throw new HttpError(409, `Du hast schon ${taken.name} vorgeschlagen.`);
  if (taken) throw new HttpError(409, `${taken.name} steht schon zur Wahl.`);
  const photo = await cityPhoto(name, get);
  const added = await db.query(
    `INSERT INTO trip.cities (name, name_key, photo_url, photo_credit, photo_link, proposed_by)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING id`,
    [name, key, photo?.url ?? null, photo?.credit ?? null, photo?.link ?? null, me],
  );
  if (!added.length) throw new HttpError(409, 'Die Stadt konnte nicht vorgeschlagen werden. Lade die Seite neu.');
}

export async function withdrawCity(db: Database, me: string) {
  await inTurn(db, me, async (tx) => {
    const mine = await first<{ id: number; name: string }>(tx, 'SELECT id, name FROM trip.cities WHERE proposed_by = $1 FOR UPDATE', [me]);
    if (!mine) return;
    if (await first(tx, 'SELECT 1 FROM trip.ideas WHERE city_id = $1', [mine.id])) {
      throw new HttpError(409, `Für ${mine.name} gibt es schon Aktivitäten. Die müssten zuerst gelöscht werden.`);
    }
    await tx.query('DELETE FROM trip.cities WHERE id = $1', [mine.id]);
  });
}

export async function voteDate(db: Db, me: string, body: Body) {
  if (!WEEKENDS.some((w) => w.id === body.weekend)) throw new HttpError(400, 'Dieses Wochenende gibt es nicht.');
  await toggle(db, 'date_votes', 'weekend', body.weekend as string, me, flag(body.on));
}

export async function voteInterest(db: Db, me: string, body: Body) {
  if (!INTERESTS.some((i) => i.id === body.interest)) throw new HttpError(400, 'Dieses Interesse gibt es nicht.');
  await toggle(db, 'interest_votes', 'interest', body.interest as string, me, flag(body.on));
}

async function toggle(db: Db, table: 'date_votes' | 'interest_votes', column: 'weekend' | 'interest', key: string, me: string, on: boolean) {
  const sql = on
    ? `INSERT INTO trip.${table} (${column}, person_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`
    : `DELETE FROM trip.${table} WHERE ${column} = $1 AND person_id = $2`;
  await db.query(sql, [key, me]);
}

export async function addIdea({ db, fetch: get = fetch }: Env, me: string, body: Body) {
  const url = webLink(body.url);
  const title = line(body.title, 80, 'Gib dem Vorschlag noch einen kurzen Namen.');
  if (typeof body.category !== 'string' || !Object.hasOwn(CATEGORIES, body.category)) throw new HttpError(400, 'Wähl eine Kategorie aus.');
  const city = id(body.city);
  const image = await linkImage(url, get);
  await inTurn(db, me, async (tx) => {
    await requireCity(tx, city);
    if ((await count(tx, 'ideas', me)) >= MAX_IDEAS) throw new HttpError(409, `Du hast schon ${MAX_IDEAS} Vorschläge eingebracht. Lösch zuerst einen davon.`);
    await tx.query('INSERT INTO trip.ideas (title, url, image_url, category, city_id, person_id) VALUES ($1, $2, $3, $4, $5, $6)', [
      title,
      url,
      image,
      body.category,
      city,
      me,
    ]);
  });
}

export async function removeIdea(db: Db, me: string, idea: number) {
  await db.query('DELETE FROM trip.ideas WHERE id = $1 AND person_id = $2', [idea, me]);
}

function id(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2_147_483_647) throw new HttpError(400, 'Die Anfrage ist ungültig.');
  return value;
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new HttpError(400, 'Die Anfrage ist ungültig.');
  return value;
}

function line(value: unknown, max: number, missing: string): string {
  const text = typeof value === 'string' ? value.replace(/[\s\0]+/g, ' ').trim() : '';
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
