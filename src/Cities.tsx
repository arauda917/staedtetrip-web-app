import { Check } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import type { City, TripState } from '../supabase/functions/_shared/api.ts';
import { MAX_CITY_VOTES, PEOPLE } from '../supabase/functions/_shared/trip.ts';
import { Avatar, Credit, Photo, person, Section } from './parts';
import type { Send } from './useTrip';

export function Cities({ state, send }: { state: TripState; send: Send }) {
  const used = state.cities.filter((c) => c.votes.includes(state.me)).length;
  const left = MAX_CITY_VOTES - used;
  const note = left === 0 ? 'Deine sind beide vergeben.' : left === 1 ? 'Du hast noch eine.' : 'Du hast noch beide.';
  return (
    <Section id="staedte" title="Wohin fahren wir?" note={`Jeder hat zwei Stimmen. ${note}`}>
      <div className="tiles">
        {state.cities.map((city) => (
          <Tile key={city.id} city={city} me={state.me} free={left > 0} send={send} />
        ))}
      </div>
      <Propose mine={state.cities.find((c) => c.proposedBy === state.me)} send={send} />
    </Section>
  );
}

function Tile({ city, me, free, send }: { city: City; me: string; free: boolean; send: Send }) {
  const on = city.votes.includes(me);
  return (
    <article className="tile">
      {city.photo && <Photo url={city.photo.url} alt={city.name} sizes="(max-width: 700px) 100vw, 50vw" eager />}
      <div className="tile-top">
        {city.proposedBy && <span className="tag">Vorschlag von {person(city.proposedBy).name}</span>}
        {city.photo && <Credit photo={city.photo} />}
      </div>
      <div className="tile-foot">
        <h3>{city.name}</h3>
        <div className="votes">
          <span>
            {city.votes.length} von {PEOPLE.length} sind dafür
          </span>
          <span className="avatars">
            {city.votes.map((id) => (
              <Avatar key={id} id={id} />
            ))}
          </span>
        </div>
        <button type="button" aria-pressed={on} disabled={!on && !free} onClick={() => send('PUT', '/city-votes', { city: city.id, on: !on })}>
          {on && <Check aria-hidden="true" />}
          {on ? 'Dabei' : free ? 'Dafür stimmen' : 'Keine Stimme frei'}
        </button>
      </div>
    </article>
  );
}

function Propose({ mine, send }: { mine?: City; send: Send }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  if (mine) {
    return (
      <div className="propose done">
        <span>Dein Vorschlag: {mine.name}</span>
        <button type="button" onClick={() => send('DELETE', '/cities')}>
          Zurückziehen
        </button>
      </div>
    );
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    if (await send('POST', '/cities', { name })) setName('');
    setBusy(false);
  };
  return (
    <form className="propose" onSubmit={submit}>
      <label>
        Deine Stadt fehlt? Du kannst eine vorschlagen.
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="z. B. Kopenhagen" required />
      </label>
      <button type="submit" disabled={busy}>
        {busy ? 'Suche Foto …' : 'Stadt vorschlagen'}
      </button>
    </form>
  );
}
