import { describe, expect, it } from 'vitest';
import type { Idea } from '../supabase/functions/_shared/api.ts';
import { buildPlan } from '../supabase/functions/_shared/plan.ts';
import { type Category, tripDay, WEEKENDS } from '../supabase/functions/_shared/trip.ts';

let next = 1;
const idea = (category: Category, by = 'paul', city = 1): Idea => ({ id: next++, title: category, url: 'https://example.com/', image: null, category, city, by });
const used = (plan: ReturnType<typeof buildPlan>) => plan.days.flatMap((d) => d.items).flatMap((i) => (i.idea ? [i.idea] : []));

describe('Möglicher Zeitplan', () => {
  it('zeigt ohne Vorschläge nur die Flüge und offene Zeiten', () => {
    const plan = buildPlan({ ideas: [], interests: {} }, 1);
    expect(plan.days.map((d) => d.name)).toEqual(['Donnerstag', 'Freitag', 'Samstag', 'Sonntag']);
    expect(plan.days[0].items[0].fixed).toBe('hinflug');
    expect(plan.days[3].items.at(-1)!.fixed).toBe('rueckflug');
    expect(used(plan)).toEqual([]);
  });

  it('plant jeden Vorschlag höchstens einmal und lässt andere Städte weg', () => {
    const ideas = [...Array.from({ length: 6 }, () => idea('essen')), idea('kultur', 'lars', 2)];
    const plan = buildPlan({ ideas, interests: {} }, 1);
    const ids = used(plan).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length + plan.left.length).toBe(6);
    expect(used(plan).every((i) => i.city === 1)).toBe(true);
  });

  it('richtet sich nach dem gemeinsamen Interesse', () => {
    // Freitags spät kommt sonst zuerst die Kneipe dran.
    const friday = buildPlan({ ideas: [idea('feiern'), idea('kneipe'), idea('kneipe')], interests: { feiern: ['a', 'b', 'c'] } }, 1).days[1].items.at(-1)!;
    expect(friday.idea?.category).toBe('feiern');
  });

  it('verteilt die Plätze fair auf die Personen', () => {
    const ideas = [idea('essen', 'paul'), idea('essen', 'paul'), idea('essen', 'paul'), idea('essen', 'lars')];
    const plan = buildPlan({ ideas, interests: {} }, 1);
    expect(used(plan).some((i) => i.by === 'lars')).toBe(true);
  });
});

describe('Wochenenden', () => {
  it('reichen vom 1. April bis Ende September 2027', () => {
    expect(WEEKENDS).toHaveLength(26);
    expect(WEEKENDS[0].id).toBe('2027-04-01');
    expect(WEEKENDS.at(-1)!.long).toBe('23.–26. September');
    expect(WEEKENDS.every((w) => new Date(w.id).getUTCDay() === 4)).toBe(true);
  });
  it('rechnen über Monatsgrenzen richtig', () => {
    expect(WEEKENDS.find((w) => w.id === '2027-04-29')!.long).toBe('29. April – 2. Mai');
    expect(tripDay('2027-04-29', 3)).toBe('2. Mai');
  });
});
