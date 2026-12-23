import type { TripState } from '../shared/api';
import { monthName, PEOPLE, WEEKENDS, type Weekend, YEAR } from '../shared/trip';
import { Art, Section } from './parts';
import type { RankedWeekend } from './results';
import type { Send } from './useTrip';

const TRIP = [
  ['w-hin', 'Donnerstag', 'Hinflug abends'],
  ['w-tag', 'Freitag', 'Ganzer Tag'],
  ['w-tag', 'Samstag', 'Ganzer Tag'],
  ['w-rueck', 'Sonntag', 'Rückflug abends'],
];
const SHADES = ['#f3f5fa', '#e0e8fa', '#c3d3f6', '#a9c0f1', '#8eabeb', '#7197e6'];
const MONTHS = [...new Set(WEEKENDS.map((w) => w.month))];
const ALL = PEOPLE.length;

export function Weekends({ state, ranking, send }: { state: TripState; ranking: RankedWeekend[]; send: Send }) {
  return (
    <Section
      id="zeitraum"
      title={`Wann haben alle ${YEAR} Zeit?`}
      note="Tippe jedes Wochenende an, an dem du kannst. So viele du willst, immer Donnerstag bis Sonntag."
    >
      <ol className="trip" aria-label="Ablauf des langen Wochenendes">
        {TRIP.map(([art, day, text]) => (
          <li key={day}>
            <Art name={art} />
            <div>
              <b>{day}</b>
              <span>{text}</span>
            </div>
          </li>
        ))}
      </ol>
      <div className="calendar">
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
        <Result ranking={ranking} />
      </div>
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
      style={{ background: all ? '#ffd84d' : SHADES[Math.min(free.length, SHADES.length - 1)] }}
      onClick={() => send('PUT', '/dates', { weekend: weekend.id, on: !on })}
    >
      <b>
        {weekend.short}
        {on && (
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 9.500 7.500 14 15 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </b>
      <span>
        {all ? 'Alle können' : count}
        {weekend.holiday && (
          <>
            <br />
            {weekend.holiday}
          </>
        )}
      </span>
    </button>
  );
}

function Result({ ranking }: { ranking: RankedWeekend[] }) {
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
      <div>
        <p>{full ? 'Da können alle' : 'Am nächsten dran'}</p>
        <strong>
          {best.long} {YEAR}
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
