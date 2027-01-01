import type { TripState } from '../supabase/functions/_shared/api.ts';
import { INTERESTS } from '../supabase/functions/_shared/trip.ts';
import { person, Section } from './parts';
import type { Send } from './useTrip';

export function Interests({ state, send }: { state: TripState; send: Send }) {
  return (
    <Section id="interessen" title="Ich habe Interesse an" note="Die Zahl zeigt, wie viele von euch das möchten.">
      <div className="chips">
        {INTERESTS.map(({ id, name }) => {
          const fans = state.interests[id] ?? [];
          const on = fans.includes(state.me);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              title={fans.map((fan) => person(fan).name).join(', ')}
              onClick={() => send('PUT', '/interests', { interest: id, on: !on })}
            >
              {name}
              <span>{fans.length}</span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}
