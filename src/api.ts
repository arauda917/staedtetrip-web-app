import type { Entry } from '../supabase/functions/_shared/api.ts';

const SERVER = import.meta.env.VITE_SUPABASE_URL;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Admin und Person sind getrennt angemeldet. */
const keyFor = (path: string) => (path.startsWith('/admin') ? 'staedtetrip-admin' : 'staedtetrip-sitzung');

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!SERVER) throw new ApiError(0, 'Die App ist noch nicht mit Supabase verbunden.');
  const key = keyFor(path);
  const headers: Record<string, string> = { 'X-Sitzung': localStorage.getItem(key) ?? '' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(`${SERVER}/functions/v1/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Keine Verbindung. Prüf dein Internet und versuch es noch einmal.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new ApiError(response.status, data?.error ?? 'Da ist etwas schiefgelaufen.');
  return data as T;
}

/** Meldet an und merkt sich den Schlüssel auf diesem Gerät. */
export async function logIn<T>(path: '/login' | '/admin/login', body: unknown): Promise<T> {
  const { token, data } = await api<Entry<T>>('POST', path, body);
  localStorage.setItem(keyFor(path), token);
  return data;
}

export async function logOut(path: '/logout' | '/admin/logout'): Promise<void> {
  await api('POST', path);
  localStorage.removeItem(keyFor(path));
}

export const message = (error: unknown) => (error instanceof Error ? error.message : 'Da ist etwas schiefgelaufen.');
