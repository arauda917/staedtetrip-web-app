import { PEOPLE } from '../shared/trip';

/**
 * Schritte zum Aufbau der Datenbank. Bereits veröffentlichte Schritte nie ändern,
 * sondern neue anhängen: Der Worker führt beim Start nur die fehlenden aus.
 * So braucht das Deployment keine eigenen Rechte für die Datenbank.
 */
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE people (
      id TEXT PRIMARY KEY,
      pin_hash TEXT
    )`,
    `CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY,
      person_id TEXT REFERENCES people(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    )`,
    `CREATE TABLE login_guard (
      key TEXT PRIMARY KEY,
      fails INTEGER NOT NULL DEFAULT 0,
      locks INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE cities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      proposed_by TEXT UNIQUE REFERENCES people(id)
    )`,
    `CREATE TABLE city_votes (
      city_id INTEGER NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      person_id TEXT NOT NULL REFERENCES people(id),
      PRIMARY KEY (city_id, person_id)
    )`,
    `CREATE TABLE date_votes (
      weekend TEXT NOT NULL,
      person_id TEXT NOT NULL REFERENCES people(id),
      PRIMARY KEY (weekend, person_id)
    )`,
    `CREATE TABLE interest_votes (
      interest TEXT NOT NULL,
      person_id TEXT NOT NULL REFERENCES people(id),
      PRIMARY KEY (interest, person_id)
    )`,
    `CREATE TABLE ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      category TEXT NOT NULL,
      city_id INTEGER NOT NULL REFERENCES cities(id),
      person_id TEXT NOT NULL REFERENCES people(id)
    )`,
    `INSERT INTO people (id) VALUES ${PEOPLE.map((p) => `('${p.id}')`).join(', ')}`,
    `INSERT INTO cities (name, name_key) VALUES ('Wien', 'wien'), ('Barcelona', 'barcelona')`,
  ],
];

let ready: Promise<void> | undefined;

export function ensureSchema(db: D1Database): Promise<void> {
  ready ??= migrate(db).catch((error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

async function migrate(db: D1Database) {
  await db.prepare('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER PRIMARY KEY)').run();
  const current = async () =>
    (await db.prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_version').first<{ version: number }>())!.version;
  for (let version = (await current()) + 1; version <= MIGRATIONS.length; version++) {
    try {
      // batch() ist eine Transaktion. Die Versionsnummer zuerst: Läuft derselbe
      // Schritt gleichzeitig woanders, scheitert dieser hier vollständig.
      await db.batch([
        db.prepare('INSERT INTO schema_version (version) VALUES (?)').bind(version),
        ...MIGRATIONS[version - 1].map((sql) => db.prepare(sql)),
      ]);
    } catch (error) {
      if ((await current()) < version) throw error;
    }
  }
}
