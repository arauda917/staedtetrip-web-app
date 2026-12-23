import { PEOPLE } from '../shared/trip';
import { Cities } from './Cities';
import { Ideas } from './Ideas';
import { Interests } from './Interests';
import { Login } from './Login';
import { Plan } from './Plan';
import { Avatar, person } from './parts';
import { leadingCity, rankWeekends } from './results';
import { useTrip } from './useTrip';
import { Weekends } from './Weekends';

export function App() {
  const { state, error, setError, refresh, send, enter, leave } = useTrip();

  if (state === undefined) {
    return (
      <main className="loading" role="status">
        {error ? (
          <>
            <p>{error}</p>
            <button type="button" className="primary" onClick={refresh}>
              Noch einmal versuchen
            </button>
          </>
        ) : (
          <p>Wird geladen …</p>
        )}
      </main>
    );
  }
  if (state === null) return <Login onEnter={enter} />;

  const ranking = rankWeekends(state);
  const city = leadingCity(state);
  return (
    <>
      <header>
        <h1>Unser Städtetrip</h1>
        <nav aria-label="Bereiche">
          <a href="#staedte">Städte</a>
          <a href="#zeitraum">Wochenende</a>
          <a href="#interessen">Interessen</a>
          <a href="#vorschlaege">Vorschläge</a>
          <a href="#zeitplan">Zeitplan</a>
        </nav>
        <div className="me">
          <span className="avatars">
            {PEOPLE.map((p) => (
              <Avatar key={p.id} id={p.id} />
            ))}
          </span>
          <span>Du bist {person(state.me).name}</span>
          <button type="button" className="link" onClick={leave}>
            Abmelden
          </button>
        </div>
      </header>
      <main>
        <Cities state={state} send={send} />
        <Weekends state={state} ranking={ranking} send={send} />
        <Interests state={state} send={send} />
        <Ideas state={state} leader={city} send={send} />
        <Plan state={state} city={city} best={ranking[0]} />
      </main>
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>
            Schließen
          </button>
        </div>
      )}
    </>
  );
}
