import { Delete } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { TripState } from '../supabase/functions/_shared/api.ts';
import { PEOPLE } from '../supabase/functions/_shared/trip.ts';
import { ApiError, logIn, message } from './api';
import { Avatar, Beta, Credit, Photo, person, START } from './parts';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

export function Login({ onEnter }: { onEnter: (state: TripState) => void }) {
  const [who, setWho] = useState('');
  return (
    <main className="login">
      <div className="login-photo">
        <Photo url={START.url} alt="Blick über die Dächer von Wien" sizes="(max-width: 800px) 100vw, 60vw" eager />
        <Credit photo={START} />
      </div>
      <div className="login-side">
        <Beta />
        <div className="login-box">
          {who ? (
            <PinPad key={who} who={who} onEnter={onEnter} onBack={() => setWho('')} />
          ) : (
            <>
              <h1>Unser Städtetrip</h1>
              <p className="lead">Wer bist du?</p>
              <div className="names">
                {PEOPLE.map((p) => (
                  <button key={p.id} type="button" onClick={() => setWho(p.id)}>
                    <Avatar id={p.id} size={42} />
                    {p.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="hint">PIN vergessen? Frag Andy R. nach einer neuen.</p>
        </div>
      </div>
    </main>
  );
}

function PinPad({ who, onEnter, onBack }: { who: string; onEnter: (state: TripState) => void; onBack: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const pad = useRef<HTMLDivElement>(null);
  const busy = pin.length === 4;

  // Fokus, damit auch die Tastatur funktioniert
  useEffect(() => pad.current?.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (pin.length < 4) return;
    let current = true;
    logIn<TripState>('/login', { person: who, pin })
      .then((state) => current && onEnter(state))
      .catch((reason) => {
        if (!current) return;
        setPin('');
        setError(message(reason));
        setLocked(reason instanceof ApiError && reason.status === 429);
        pad.current?.focus({ preventScroll: true });
      });
    return () => {
      current = false;
    };
  }, [pin, who, onEnter]);

  const press = (key: string) => {
    if (busy || locked) return;
    if (key === '⌫') return setPin(pin.slice(0, -1));
    setError('');
    // Funktionsform, damit sehr schnelles Tippen keine Ziffer verschluckt
    setPin((old) => (old.length < 4 ? old + key : old));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === 'Backspace') press('⌫');
  };

  return (
    <div className="pin" role="group" aria-label="PIN eingeben" tabIndex={-1} ref={pad} onKeyDown={onKey}>
      <Avatar id={who} size={68} />
      <h1>Hallo {person(who).name}</h1>
      <p>Gib deine vierstellige PIN ein.</p>
      <div className={error ? 'dots wrong' : 'dots'} role="img" aria-label={`${pin.length} von 4 Ziffern eingegeben`}>
        {[0, 1, 2, 3].map((k) => (
          <span key={k} className={k < pin.length ? 'full' : k === pin.length ? 'next' : ''} />
        ))}
      </div>
      <p className="error" role="alert">
        {error}
      </p>
      <div className="keys">
        {KEYS.map((key) =>
          key ? (
            <button key={key} type="button" disabled={locked} aria-label={key === '⌫' ? 'Letzte Ziffer löschen' : key} onClick={() => press(key)}>
              {key === '⌫' ? <Delete aria-hidden="true" /> : key}
            </button>
          ) : (
            <span key="leer" />
          ),
        )}
      </div>
      <button type="button" className="link" onClick={onBack}>
        Andere Person wählen
      </button>
    </div>
  );
}
