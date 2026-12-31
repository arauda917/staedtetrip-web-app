import { useCallback, useEffect, useRef, useState } from 'react';
import type { TripState } from '../supabase/functions/_shared/api.ts';
import { ApiError, api, logOut, message } from './api';

const REFRESH = 20_000;

/** Sendet eine Änderung und meldet, ob sie geklappt hat. */
export type Send = (method: string, path: string, body?: unknown) => Promise<boolean>;

export function useTrip() {
  /** undefined = wird geladen, null = nicht angemeldet */
  const [state, setState] = useState<TripState | null>();
  const [error, setError] = useState('');
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const changes = useRef(0);

  const refresh = useCallback(async () => {
    const before = changes.current;
    try {
      const next = await api<TripState>('GET', '/state');
      // Eine Änderung, die inzwischen lief, ist neuer als diese Antwort.
      if (before === changes.current) setState(next);
      setError('');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        if (before === changes.current) setState(null);
        setError('');
      } else setError(message(reason));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const update = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = setInterval(update, REFRESH);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [refresh]);

  // Nacheinander, damit bei schnellen Klicks die letzte Antwort auch die neueste ist.
  const send: Send = useCallback((method, path, body) => {
    changes.current++;
    const run = queue.current.then(async () => {
      try {
        setState(await api<TripState>(method, path, body));
        setError('');
        return true;
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) setState(null);
        else setError(message(reason));
        return false;
      } finally {
        changes.current++;
      }
    });
    queue.current = run;
    return run;
  }, []);

  const enter = useCallback((next: TripState) => {
    changes.current++;
    setError('');
    setState(next);
  }, []);

  const leave = useCallback(async () => {
    changes.current++;
    try {
      await logOut('/logout');
      setError('');
      setState(null);
    } catch (reason) {
      setError(message(reason));
    }
  }, []);

  return { state, error, setError, refresh, send, enter, leave };
}
