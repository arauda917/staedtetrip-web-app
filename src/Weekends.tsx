import { Check, PlaneLanding, PlaneTakeoff, Sun } from 'lucide-react';
import type { City, TripState } from '../supabase/functions/_shared/api.ts';
import { monthName, PEOPLE, WEEKENDS, type Weekend, YEAR } from '../supabase/functions/_shared/trip.ts';
import { Photo, Section } from './parts';
import type { RankedWeekend } from './results';
import type { Send } from './useTrip';

const TRIP = [
  [PlaneTakeoff, 'Donnerstag', 'Hinflug abends'],
  [Sun, 'Freitag', 'Ganzer Tag'],
  [Sun, 'Samstag', 'Ganzer Tag'],
  [PlaneLanding, 'Sonntag', 'Rückflug abends'],
] as const;
const MONTHS = [...new Set(WEEKENDS.map((w) => w.month))];
const ALL = PEOPLE.length;

export function Weekends({ state, ranking, city, send }: { state: TripState; ranking: RankedWeekend[]; city?: City; send: Send }) {
  return (
    <Section
      id="zeitraum"
      title={`Wann haben alle ${YEAR} Zeit?`}
      note="Tippe jedes Wochenende an, an dem du kannst. So viele du willst, immer Donnerstag bis Sonntag."
    >
      <ol className="trip" aria-label="Ablauf des langen Wochenendes">
        {TRIP.map(([Icon, day, text]) => (
          <li key={day}>
            <Icon aria-hidden="true" />
            <div>
              <b>{day}</b>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ol>
      <div className="months">
          {MONTHS.map((month) => (
            <div key={month}>
              <h3>
                {monthName(month)} {YEAR}
              </h3>
              <div className="weekends">
                {WEEKENDS.filter((w) => w.month === month).map((w) => (
                  <Day key={w.id} weekend={w} free={state.dates[w.id] ?? []} me={state.me} send={send} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <Result ranking={ranking} city={city} />
    </Section>
  );
}

function Day({ weekend, free, me, send }: { weekend: Weekend; free: string[]; me: string; send: Send }) {
  const on = free.includes(me);
  const all = free.length === ALL;
  const count = `${free.length} von ${ALL}`;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${weekend.long} ${YEAR}, ${count} können${weekend.holiday ? `, ${weekend.holiday}` : ''}`}
      className={all ? 'all' : undefined}
      onClick={() => send('PUT', '/dates', { weekend: weekend.id, on: !on })}
    >
      <b>
        {weekend.short}
        {on && <Check aria-hidden="true" />}
      </b>
      <span>
        {all ? 'Alle können' : count}
        {weekend.holiday && `, ${weekend.holiday}`}
      </span>
      <span className="meter" aria-hidden="true">
        {PEOPLE.map((p, k) => (
          <i key={p.id} className={k < free.length ? 'on' : undefined} />
        ))}
      </span>
    </button>
  );
}

function Result({ ranking, city }: { ranking: RankedWeekend[]; city?: City }) {
  const best = ranking[0];
  if (!best.free.length) {
    return (
      <aside className="result" aria-live="polite">
        <strong>Noch keine Stimmen</strong>
        <p>Sobald ihr Wochenenden antippt, steht hier, wann die meisten können.</p>
      </aside>
    );
  }
  const full = ranking.filter((w) => w.free.length === ALL).length;
  return (
    <aside className="result" aria-live="polite">
      {city?.photo && <Photo url={city.photo.url} alt="" sizes="(max-width: 900px) 100vw, 40vw" />}
      <div>
        <p>{full ? 'Da können alle' : 'Am nächsten dran'}</p>
        <strong>
          {/* Verbinder um den Strich, damit das Datum nicht mitten im Bereich umbricht */}
          {best.long.replace('.–', '.\u2060–\u2060').replace(/ (?=\S+$)/, '\u00a0')} {YEAR}
        </strong>
        <p>
          {full > 1
            ? `Insgesamt passen ${full} Wochenenden für alle.`
            : full
              ? 'Das einzige Wochenende, das für alle passt.'
              : 'Noch passt kein Wochenende für alle.'}
        </p>
      </div>
      <ol>
        {ranking
          .slice(0, 4)
          .filter((w) => w.free.length)
          .map((w) => (
            <li key={w.id}>
              <b>
                <span>{w.long}</span>
                <span>
                  {w.free.length} von {ALL}
                </span>
              </b>
              <ul>
                {PEOPLE.map((p) => {
                  const yes = w.free.includes(p.id);
                  return (
                    <li key={p.id} className={yes ? 'yes' : 'no'}>
                      {p.name}
                      <span className="sr">{yes ? ' kann' : ' hat nicht zugesagt'}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
      </ol>
    </aside>
  );
}
