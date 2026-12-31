/** Feste Daten der Reise, die Server und Oberfläche gemeinsam nutzen. */
export const YEAR = 2027;
export const MAX_CITY_VOTES = 2;
export const MAX_IDEAS = 5;

export const PEOPLE = [
  { id: 'andy-r', name: 'Andy R.', initials: 'AR', color: '#c93620' },
  { id: 'paul', name: 'Paul', initials: 'P', color: '#1c46b8' },
  { id: 'lars', name: 'Lars', initials: 'L', color: '#8a2f86' },
  { id: 'jan', name: 'Jan', initials: 'J', color: '#23714a' },
  { id: 'timo', name: 'Timo', initials: 'T', color: '#8a5200' },
  { id: 'andy-ue', name: 'Andy Ue.', initials: 'AU', color: '#0b6a78' },
] as const;

export const CATEGORIES = {
  cafe: 'Café',
  kultur: 'Kultur',
  essen: 'Essen',
  kneipe: 'Kneipe',
  feiern: 'Feiern',
  draussen: 'Draußen',
} as const;
export type Category = keyof typeof CATEGORIES;

/** Interessen und die Vorschlagskategorie, die sie im Zeitplan nach vorn bringen. */
export const INTERESTS: { id: string; name: string; category: Category | null }[] = [
  { id: 'kneipentour', name: 'Kneipentour', category: 'kneipe' },
  { id: 'essen', name: 'Essen gehen', category: 'essen' },
  { id: 'cafe', name: 'Café und Frühstück', category: 'cafe' },
  { id: 'museum', name: 'Museum', category: 'kultur' },
  { id: 'feiern', name: 'Feiern gehen', category: 'feiern' },
  { id: 'sehenswuerdigkeiten', name: 'Sehenswürdigkeiten', category: 'kultur' },
  { id: 'viertel', name: 'Durch Viertel schlendern', category: 'draussen' },
  { id: 'markt', name: 'Markt und Streetfood', category: 'essen' },
  { id: 'aussicht', name: 'Aussicht und Rooftop', category: 'draussen' },
  { id: 'konzert', name: 'Konzert oder Theater', category: 'kultur' },
  { id: 'park', name: 'Park und Wasser', category: 'draussen' },
  { id: 'shoppen', name: 'Shoppen', category: null },
];

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const HOLIDAYS: Record<string, string> = {
  '2027-05-06': 'Himmelfahrt',
  '2027-05-13': 'Pfingsten',
  '2027-05-27': 'Fronleichnam',
};
const DAY = 86_400_000;

export interface Weekend {
  /** Datum des Donnerstags, z. B. 2027-06-10 */
  id: string;
  month: number;
  short: string;
  long: string;
  holiday: string;
}

/** Alle Wochenenden (Donnerstag bis Sonntag), die ganz zwischen April und Ende September liegen. */
export const WEEKENDS: Weekend[] = (() => {
  const list: Weekend[] = [];
  const last = Date.UTC(YEAR, 8, 30);
  let time = Date.UTC(YEAR, 3, 1);
  while (new Date(time).getUTCDay() !== 4) time += DAY;
  for (; time + 3 * DAY <= last; time += 7 * DAY) {
    const from = new Date(time);
    const to = new Date(time + 3 * DAY);
    const [d1, m1, d2, m2] = [from.getUTCDate(), from.getUTCMonth(), to.getUTCDate(), to.getUTCMonth()];
    const id = from.toISOString().slice(0, 10);
    list.push({
      id,
      month: m1,
      short: m1 === m2 ? `${d1}.–${d2}.` : `${d1}.${m1 + 1}.–${d2}.${m2 + 1}.`,
      long: m1 === m2 ? `${d1}.–${d2}. ${MONTHS[m1]}` : `${d1}. ${MONTHS[m1]} – ${d2}. ${MONTHS[m2]}`,
      holiday: HOLIDAYS[id] ?? '',
    });
  }
  return list;
})();

export const monthName = (month: number) => MONTHS[month];

/** Datum eines Reisetags, 0 = Donnerstag bis 3 = Sonntag. */
export function tripDay(weekend: string, offset: number): string {
  const date = new Date(Date.parse(weekend + 'T00:00:00Z') + offset * DAY);
  return `${date.getUTCDate()}. ${MONTHS[date.getUTCMonth()]}`;
}
