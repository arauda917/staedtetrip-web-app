import { type FormEvent, useState } from 'react';
import type { City, TripState } from '../supabase/functions/_shared/api.ts';
import { CATEGORIES, type Category, MAX_IDEAS } from '../supabase/functions/_shared/trip.ts';
import { Avatar, person, Section, Thumb } from './parts';
import type { Send } from './useTrip';

const isMaps = (url: string) => /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|(www\.)?google\.[a-z.]+\/maps)/.test(url);
const categories = Object.entries(CATEGORIES) as [Category, string][];

export function Ideas({ state, leader, send }: { state: TripState; leader?: City; send: Send }) {
  const [filter, setFilter] = useState<Category | 'alle'>('alle');
  const mine = state.ideas.filter((i) => i.by === state.me).length;
  const rows = state.ideas.filter((i) => filter === 'alle' || i.category === filter);
  const cityName = (id: number) => state.cities.find((c) => c.id === id)?.name ?? '';
  return (
    <Section id="vorschlaege" title="Was wollen wir machen?" note={`Du hast ${mine} von ${MAX_IDEAS} Vorschlägen genutzt.`}>
      {mine < MAX_IDEAS ? (
        <Add cities={state.cities} leader={leader} send={send} onAdded={() => setFilter('alle')} />
      ) : (
        <p className="full">Deine {MAX_IDEAS} Vorschläge sind vergeben. Lösch einen, um einen neuen einzubringen.</p>
      )}
      <div className="filters" role="group" aria-label="Nach Kategorie filtern">
        {[['alle', 'Alle'] as const, ...categories].map(([id, name]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {name} {id === 'alle' ? state.ideas.length : state.ideas.filter((i) => i.category === id).length}
          </button>
        ))}
      </div>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              <th scope="col">Vorschlag</th>
              <th scope="col">Kategorie</th>
              <th scope="col">Von</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((idea) => (
              <tr key={idea.id}>
                <th scope="row">
                  <div className="idea">
                    <Thumb idea={idea} />
                    <div>
                      <b>{idea.title}</b>
                      <span>{cityName(idea.city)}</span>
                      <a href={idea.url} target="_blank" rel="noopener noreferrer">
                        {isMaps(idea.url) ? 'Auf Google Maps ansehen' : 'Link öffnen'}
                      </a>
                    </div>
                  </div>
                </th>
                <td>{CATEGORIES[idea.category]}</td>
                <td>
                  <div className="by">
                    <Avatar id={idea.by} size={30} />
                    {person(idea.by).name}
                  </div>
                  {idea.by === state.me && (
                    <button type="button" className="link" aria-label={`${idea.title} löschen`} onClick={() => send('DELETE', `/ideas/${idea.id}`)}>
                      Löschen
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="empty">{filter === 'alle' ? 'Noch keine Vorschläge. Mach den Anfang!' : `In ${CATEGORIES[filter]} gibt es noch keinen Vorschlag.`}</p>
      )}
    </Section>
  );
}

function Add({ cities, leader, send, onAdded }: { cities: City[]; leader?: City; send: Send; onAdded: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Category>('essen');
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<number>();
  // Ohne eigene Wahl gilt die Stadt, die gerade vorn liegt.
  const city = cities.find((c) => c.id === chosen) ?? leader ?? cities[0];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const added = await send('POST', '/ideas', { url, title, category, city: city.id });
    setBusy(false);
    if (added) {
      setUrl('');
      setTitle('');
      onAdded();
    }
  };
  return (
    <form className="add" onSubmit={submit}>
      <label className="wide">
        Link oder Google-Maps-Link
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={2000} placeholder="https://maps.app.goo.gl/…" required />
      </label>
      <label>
        Was ist es?
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="z. B. Bootsfahrt" required />
      </label>
      <label>
        Kategorie
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {categories.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Stadt
        <select value={city.id} onChange={(e) => setChosen(Number(e.target.value))}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? 'Wird geladen …' : 'Vorschlagen'}
      </button>
    </form>
  );
}
