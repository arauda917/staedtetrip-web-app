import type { Category } from './trip.ts';

export interface Photo {
  url: string;
  credit: string;
  link: string;
}

export interface City {
  id: number;
  name: string;
  /** Person, die die Stadt vorgeschlagen hat; leer bei den Startvorschlägen. */
  proposedBy: string | null;
  photo: Photo | null;
  votes: string[];
}

export interface Idea {
  id: number;
  title: string;
  url: string;
  /** Vorschaubild der verlinkten Seite */
  image: string | null;
  category: Category;
  city: number;
  by: string;
}

/** Alles, was die angemeldete Person sieht. Stimmen sind Listen von Personen-IDs. */
export interface TripState {
  me: string;
  cities: City[];
  dates: Record<string, string[]>;
  interests: Record<string, string[]>;
  ideas: Idea[];
}

/** Antwort nach dem Anmelden. Der Schlüssel weist den Browser bei jeder weiteren Anfrage aus. */
export interface Entry<T> {
  token: string;
  data: T;
}

export interface AdminPerson {
  id: string;
  name: string;
  hasPin: boolean;
  lockedUntil: number;
}
