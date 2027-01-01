import { Beer, Coffee, Landmark, type LucideIcon, Music, Trees, Utensils } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { Idea, Photo as PhotoSource } from '../supabase/functions/_shared/api.ts';
import { type Category, PEOPLE } from '../supabase/functions/_shared/trip.ts';

/** Foto der Anmeldeseite, bevor die Städte geladen werden dürfen */
export const START: PhotoSource = {
  url: 'https://images.unsplash.com/photo-1516550893923-42d28e5677af',
  credit: 'Jacek Dylag, Unsplash',
  link: 'https://unsplash.com/photos/st-stephens-cathedral-skyline-in-vienna-5SjAaqqCCmY',
};

/** Unsplash liefert jede Größe, andere Quellen nur das eine Bild. */
const sized = (url: string, width: number) => `${url}?auto=format&fit=crop&q=75&w=${width}`;

export function Photo({ url, alt, sizes, eager }: { url: string; alt: string; sizes: string; eager?: boolean }) {
  const [broken, setBroken] = useState('');
  if (broken === url) return null;
  const flexible = url.startsWith('https://images.unsplash.com/');
  return (
    <img
      className="photo"
      src={flexible ? sized(url, 1600) : url}
      srcSet={flexible ? [640, 1080, 1600, 2400].map((w) => `${sized(url, w)} ${w}w`).join(', ') : undefined}
      sizes={flexible ? sizes : undefined}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setBroken(url)}
    />
  );
}

export const Credit = ({ photo }: { photo: PhotoSource }) => (
  <a className="credit" href={photo.link} target="_blank" rel="noopener noreferrer">
    Foto: {photo.credit}
  </a>
);

/** Hinweis ganz oben, dass die App noch nicht fertig erprobt ist */
export const Beta = () => (
  <p className="beta">
    <b>Beta</b> Wir testen noch. Einzelnes kann sich ändern oder mal haken.
  </p>
);

const ICONS: Record<Category, LucideIcon> = { cafe: Coffee, kultur: Landmark, essen: Utensils, kneipe: Beer, feiern: Music, draussen: Trees };

/** Vorschaubild des Links, sonst das Zeichen der Kategorie */
export function Thumb({ idea }: { idea: Idea }) {
  const [broken, setBroken] = useState(false);
  const Icon = ICONS[idea.category];
  return (
    <span className="thumb" aria-hidden="true">
      {idea.image && !broken ? <img src={idea.image} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <Icon />}
    </span>
  );
}

export const person = (id: string) => PEOPLE.find((p) => p.id === id) ?? { id, name: 'Unbekannt', initials: '?', color: '#4a5876' };

export const Avatar = ({ id, size = 32 }: { id: string; size?: number }) => {
  const { name, initials, color } = person(id);
  return (
    <span className="avatar" title={name} aria-hidden="true" style={{ background: color, width: size, height: size, fontSize: Math.max(13, size * 0.38) }}>
      {initials}
    </span>
  );
};

export const Section = ({ id, title, badge, note, children }: { id: string; title: string; badge?: string; note: ReactNode; children: ReactNode }) => (
  <section id={id}>
    <div className="inner">
      <div className="head">
        <h2>
          {title}
          {badge && <span className="badge">{badge}</span>}
        </h2>
        <p>{note}</p>
      </div>
      {children}
    </div>
  </section>
);
