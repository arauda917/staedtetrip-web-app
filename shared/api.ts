import type { Category } from './trip';

export interface City {
  id: number;
  name: string;
  /** Person, die die Stadt vorgeschlagen hat; leer bei den Startvorschlägen. */
  proposedBy: string | null;
  votes: string[];
}

export interface Idea {
  id: number;
  title: string;
  url: string;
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

export interface AdminPerson {
  id: string;
  name: string;
  hasPin: boolean;
  lockedUntil: number;
}
