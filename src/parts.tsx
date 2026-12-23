import type { ReactNode } from 'react';
import { PEOPLE } from '../shared/trip';

export const Art = ({ name, label, className }: { name: string; label?: string; className?: string }) => (
  <svg className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    <use href={`#${name}`} width="100%" height="100%" />
  </svg>
);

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
