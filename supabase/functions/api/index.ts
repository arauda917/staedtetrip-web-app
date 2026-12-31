import postgres from 'postgres';
import { handle } from './app.ts';
import type { Db } from './db.ts';

// prepare: false, weil Supabase Verbindungen über einen Pooler teilen kann.
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });

const wrap = (client: postgres.Sql): Db => ({
  query: async (text, params = []) => [...(await client.unsafe(text, params as postgres.ParameterOrJSON<never>[]))] as never,
});
const db = {
  ...wrap(sql),
  transaction: <T>(work: (tx: Db) => Promise<T>) => sql.begin((tx) => work(wrap(tx as unknown as postgres.Sql))) as Promise<T>,
};

Deno.serve((request) =>
  handle(request, { db, adminPassword: Deno.env.get('ADMIN_PASSWORD'), pinSecret: Deno.env.get('PIN_SECRET') }),
);
