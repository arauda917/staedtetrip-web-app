import { type FormEvent, useCallback, useEffect, useState } from 'react';
import type { AdminPerson } from '../supabase/functions/_shared/api.ts';
import { ApiError, api, logIn, logOut, message } from './api';
import { Avatar } from './parts';

export function Admin() {
  /** undefined = wird geladen, null = nicht angemeldet */
  const [people, setPeople] = useState<AdminPerson[] | null>();
  /** Neue PINs stehen nur hier im Browser und verschwinden beim Neuladen. */
  const [pins, setPins] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const fail = useCallback((reason: unknown) => {
    const loggedOut = reason instanceof ApiError && reason.status === 401;
    if (loggedOut) setPeople(null);
    else setPeople((old) => old ?? null);
    setError(message(reason));
  }, []);

  useEffect(() => {
    api<AdminPerson[]>('GET', '/admin/people')
      .then(setPeople)
      .catch((reason) => {
        fail(reason);
        if (reason instanceof ApiError && reason.status === 401) setError('');
      });
  }, [fail]);

  const newPin = async (person: AdminPerson) => {
    if (person.hasPin && !confirm(`Neue PIN für ${person.name}? Die alte gilt dann nicht mehr, und ${person.name} muss sich neu anmelden.`)) return;
    try {
      const result = await api<{ pin: string; people: AdminPerson[] }>('POST', '/admin/pin', { person: person.id });
      setPins((old) => ({ ...old, [person.id]: result.pin }));
      setPeople(result.people);
      setError('');
    } catch (reason) {
      fail(reason);
    }
  };
  const unlock = async (person: AdminPerson) => {
    try {
      setPeople((await api<{ people: AdminPerson[] }>('POST', '/admin/unlock', { person: person.id })).people);
      setError('');
    } catch (reason) {
      fail(reason);
    }
  };
  const logout = async () => {
    try {
      await logOut('/admin/logout');
      setPins({});
      setPeople(null);
      setError('');
    } catch (reason) {
      fail(reason);
    }
  };

  return (
    <main className="admin">
      <h1>PINs verwalten</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {people === undefined && !error && <p role="status">Wird geladen …</p>}
      {people === null && (
        <Password
          onEnter={(list) => {
            setError('');
            setPeople(list);
          }}
          onError={fail}
        />
      )}
      {people && (
        <>
          <p>Erzeuge für jede Person eine PIN und schick sie ihr einzeln. Eine PIN ist nur zu sehen, bis du diese Seite schließt oder neu lädst.</p>
          <ul>
            {people.map((p) => (
              <li key={p.id}>
                <Avatar id={p.id} size={42} />
                <div>
                  <b>{p.name}</b>
                  <span>{p.lockedUntil ? 'Gesperrt nach zu vielen Versuchen' : p.hasPin ? 'Hat eine PIN' : 'Noch keine PIN'}</span>
                </div>
                {pins[p.id] && <Fresh name={p.name} pin={pins[p.id]} />}
                <span className="actions">
                  {p.lockedUntil > 0 && (
                    <button type="button" onClick={() => unlock(p)}>
                      Entsperren
                    </button>
                  )}
                  <button type="button" onClick={() => newPin(p)}>
                    {p.hasPin ? 'Neue PIN' : 'PIN erzeugen'}
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p>
            <a href="./">Zur App</a>
            <button type="button" className="link" onClick={logout}>
              Als Admin abmelden
            </button>
          </p>
        </>
      )}
    </main>
  );
}

function Fresh({ name, pin }: { name: string; pin: string }) {
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Hallo ${name}, hier planen wir unseren Städtetrip: ${location.href.split('#')[0]}\nDeine persönliche PIN: ${pin}`);
      setCopied('Kopiert');
    } catch {
      setCopied('Kopieren ging nicht');
    }
  };
  return (
    <span className="fresh">
      <strong>{pin}</strong>
      <button type="button" onClick={copy}>
        {copied || 'Nachricht kopieren'}
      </button>
    </span>
  );
}

function Password({ onEnter, onError }: { onEnter: (people: AdminPerson[]) => void; onError: (reason: unknown) => void }) {
  const [password, setPassword] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      onEnter(await logIn<AdminPerson[]>('/admin/login', { password }));
    } catch (reason) {
      setPassword('');
      onError(reason);
    }
  };
  return (
    <form className="add" onSubmit={submit}>
      <label className="wide">
        Admin-Passwort
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <button type="submit" className="primary">
        Anmelden
      </button>
    </form>
  );
}
