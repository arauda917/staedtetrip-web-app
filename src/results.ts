import type { City, TripState } from '../supabase/functions/_shared/api.ts';
import { WEEKENDS, type Weekend } from '../supabase/functions/_shared/trip.ts';

export type RankedWeekend = Weekend & { free: string[] };

/** Beste Wochenenden zuerst, bei Gleichstand das frühere. */
export const rankWeekends = (state: TripState): RankedWeekend[] =>
  WEEKENDS.map((w) => ({ ...w, free: state.dates[w.id] ?? [] })).sort((a, b) => b.free.length - a.free.length || a.id.localeCompare(b.id));

/** Stadt mit den meisten Stimmen, bei Gleichstand die zuerst eingetragene. Ohne Stimmen gibt es keine. */
export function leadingCity(state: TripState): City | undefined {
  const [first] = [...state.cities].sort((a, b) => b.votes.length - a.votes.length || a.id - b.id);
  return first?.votes.length ? first : undefined;
}
