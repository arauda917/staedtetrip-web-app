export interface Db {
  query<T>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Database extends Db {
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
}

export async function first<T>(db: Db, text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await db.query<T>(text, params))[0];
}
