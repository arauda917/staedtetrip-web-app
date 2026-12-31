import type { Idea, TripState } from './api.ts';
import { type Category, INTERESTS } from './trip.ts';

export interface PlanItem {
  when: string;
  /** Gesetzter Vorschlag; fehlt bei festen Punkten und offenen Zeiten. */
  idea?: Idea;
  fixed?: 'hinflug' | 'rueckflug';
  /** Kategorie, die an einer offenen Stelle gut passen würde. */
  wanted?: Category;
}
export interface PlanDay {
  name: string;
  items: PlanItem[];
}

type Slot = { when: string; fits: Category[] } | { when: string; fixed: 'hinflug' | 'rueckflug' };

const DAYS: { name: string; slots: Slot[] }[] = [
  { name: 'Donnerstag', slots: [{ when: 'Abends', fixed: 'hinflug' }, { when: 'Später', fits: ['kneipe', 'essen'] }] },
  {
    name: 'Freitag',
    slots: [
      { when: 'Vormittags', fits: ['cafe', 'draussen', 'kultur'] },
      { when: 'Nachmittags', fits: ['kultur', 'draussen'] },
      { when: 'Abends', fits: ['essen'] },
      { when: 'Später', fits: ['kneipe', 'feiern'] },
    ],
  },
  {
    name: 'Samstag',
    slots: [
      { when: 'Vormittags', fits: ['cafe', 'draussen', 'kultur'] },
      { when: 'Nachmittags', fits: ['draussen', 'kultur'] },
      { when: 'Abends', fits: ['essen'] },
      { when: 'Nachts', fits: ['feiern', 'kneipe'] },
    ],
  },
  { name: 'Sonntag', slots: [{ when: 'Mittags', fits: ['draussen', 'kultur', 'cafe', 'essen'] }, { when: 'Abends', fixed: 'rueckflug' }] },
];

/**
 * Verteilt die Vorschläge für eine Stadt auf das lange Wochenende.
 * Jede Tageszeit hat passende Kategorien in fester Reihenfolge; viel gemeinsames
 * Interesse kann eine spätere Kategorie nach vorn holen. Innerhalb einer Kategorie
 * kommen zuerst Personen dran, von denen noch wenig im Plan steht.
 */
export function buildPlan(state: Pick<TripState, 'ideas' | 'interests'>, city: number): { days: PlanDay[]; left: Idea[] } {
  const open = state.ideas.filter((idea) => idea.city === city).sort((a, b) => a.id - b.id);
  const planned = new Map<string, number>();
  const fans = (category: Category) =>
    new Set(INTERESTS.filter((i) => i.category === category).flatMap((i) => state.interests[i.id] ?? [])).size;

  const take = (fits: Category[]): Idea | undefined => {
    // Die bevorzugte Kategorie zählt etwas mehr, starkes Interesse kann sie aber überholen.
    const order = fits
      .map((category, rank) => ({ category, score: fans(category) - rank * 2 }))
      .sort((a, b) => b.score - a.score);
    for (const { category } of order) {
      const choice = open
        .filter((idea) => idea.category === category)
        .sort((a, b) => (planned.get(a.by) ?? 0) - (planned.get(b.by) ?? 0) || a.id - b.id)[0];
      if (choice) {
        open.splice(open.indexOf(choice), 1);
        planned.set(choice.by, (planned.get(choice.by) ?? 0) + 1);
        return choice;
      }
    }
    return undefined;
  };

  const days = DAYS.map(({ name, slots }) => ({
    name,
    items: slots.map((slot): PlanItem => {
      if ('fixed' in slot) return slot;
      const idea = take(slot.fits);
      return idea ? { when: slot.when, idea } : { when: slot.when, wanted: slot.fits[0] };
    }),
  }));
  return { days, left: open };
}
