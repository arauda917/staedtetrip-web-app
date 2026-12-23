import { type CSSProperties, type FormEvent, useState } from 'react';
import type { City, TripState } from '../shared/api';
import { MAX_CITY_VOTES, PEOPLE } from '../shared/trip';
import { Art, person, Section } from './parts';
import type { Send } from './useTrip';

/** Städte mit eigener Zeichnung und der Farbe ihres unteren Felds */
const DRAWN: Record<string, { art: string; base: string }> = {
  wien: { art: 'p-wien', base: '#3a1238' },
  barcelona: { art: 'p-bcn', base: '#0e4d68' },
  lissabon: { art: 'p-lis', base: '#7d2b20' },
};
/** Farben für alle anderen: Himmel, Ferne, Turm hell, Turm dunkel, Wasser */
const LOOKS = [
  ['#7fd0e8', '#5aaecb', '#a24a7c', '#5b2350', '#2b7fa6'],
  ['#ffb37a', '#e98a63', '#3f8a80', '#17524f', '#3b9aa0'],
  ['#a9b8f2', '#8391d8', '#c9573f', '#74271d', '#4a63b8'],
];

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
  const drawn = DRAWN[city.name.toLowerCase()];
  const [sky, far, mid, deep, water] = LOOKS[city.id % LOOKS.length];
  const colors = { '--base': drawn?.base ?? deep, '--sky': sky, '--far': far, '--mid': mid, '--deep': deep, '--water': water } as CSSProperties;
  return (
    <article className="tile" style={colors}>
      <Art name={drawn?.art ?? 'p-neu'} label={drawn ? `Illustration von ${city.name}` : `Illustration einer Altstadt am Fluss für ${city.name}`} />
      {city.proposedBy && <span className="tag">Vorschlag von {person(city.proposedBy).name}</span>}
      <div className="tile-foot">
        <div>
          <h3>{city.name}</h3>
          <span title={city.votes.map((id) => person(id).name).join(', ')}>
            {city.votes.length} von {PEOPLE.length} sind dafür
          </span>
        </div>
        <button type="button" aria-pressed={on} disabled={!on && !free} onClick={() => send('PUT', '/city-votes', { city: city.id, on: !on })}>
          {on ? 'Dabei' : free ? 'Dafür stimmen' : 'Keine Stimme frei'}
        </button>
      </div>
    </article>
  );
}

function Propose({ mine, send }: { mine?: City; send: Send }) {
  const [name, setName] = useState('');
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
    if (await send('POST', '/cities', { name })) setName('');
  };
  return (
    <form className="propose" onSubmit={submit}>
      <label>
        Deine Stadt fehlt? Du kannst eine vorschlagen.
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="z. B. Kopenhagen" required />
      </label>
      <button type="submit">Stadt vorschlagen</button>
    </form>
  );
}
