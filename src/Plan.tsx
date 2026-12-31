import { PlaneLanding, PlaneTakeoff } from 'lucide-react';
import type { City, TripState } from '../supabase/functions/_shared/api.ts';
import { buildPlan, type PlanItem } from '../supabase/functions/_shared/plan.ts';
import { CATEGORIES, tripDay, YEAR } from '../supabase/functions/_shared/trip.ts';
import { person, Section, Thumb } from './parts';
import type { RankedWeekend } from './results';

export function Plan({ state, city, best }: { state: TripState; city?: City; best: RankedWeekend }) {
  if (!city) {
    return (
      <Section id="zeitplan" title="Möglicher Zeitplan" badge="Beta" note="Er entsteht automatisch aus euren Vorschlägen.">
        <p>Sobald eine Stadt Stimmen hat, steht hier ein erster Zeitplan.</p>
      </Section>
    );
  }
  const { days, left } = buildPlan(state, city.id);
  return (
    <Section
      id="zeitplan"
      title="Möglicher Zeitplan"
      badge="Beta"
      note={`Automatisch aus euren Vorschlägen für ${city.name} erstellt und noch sehr unsicher. Öffnungszeiten und Wege bitte selbst prüfen.`}
    >
      <div className="plan">
        {days.map((day, k) => (
          <div key={day.name}>
            <h3>{day.name}</h3>
            <p>{best.free.length ? `${tripDay(best.id, k)} ${YEAR}` : 'Datum noch offen'}</p>
            <ul>
              {day.items.map((item) => (
                <Item key={item.when} item={item} city={city.name} />
              ))}
            </ul>
          </div>
        ))}
      </div>
      {left.length > 0 && <p>Noch nicht eingeplant: {left.map((i) => i.title).join(', ')}</p>}
    </Section>
  );
}

function Item({ item, city }: { item: PlanItem; city: string }) {
  const { idea, fixed, wanted } = item;
  return (
    <li className={idea || fixed ? '' : 'open'}>
      {idea ? (
        <Thumb idea={idea} />
      ) : (
        <span className="thumb" aria-hidden="true">
          {fixed === 'hinflug' ? <PlaneTakeoff /> : fixed ? <PlaneLanding /> : null}
        </span>
      )}
      <div>
        <span className="when">{item.when}</span>
        <b>
          {idea ? (
            <a href={idea.url} target="_blank" rel="noopener noreferrer">
              {idea.title}
            </a>
          ) : fixed ? (
            fixed === 'hinflug' ? `Hinflug nach ${city}` : 'Rückflug'
          ) : (
            'Noch offen'
          )}
        </b>
        {idea && <span>Vorschlag von {person(idea.by).name}</span>}
        {wanted && <span>Passt gut: {CATEGORIES[wanted]}</span>}
      </div>
    </li>
  );
}
