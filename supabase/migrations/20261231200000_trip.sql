-- Eigenes Schema: Es ist über die öffentliche Data API von Supabase nicht erreichbar.
-- Nur die Edge Function "api" greift darauf zu. RLS ohne Regeln sperrt zusätzlich alle anderen Rollen aus.
create schema trip;
revoke all on schema trip from public;

create table trip.people (
  id text primary key,
  pin_hash text
);

-- person_id ist leer bei der Admin-Sitzung. Zeiten sind Millisekunden seit 1970.
create table trip.sessions (
  token_hash text primary key,
  person_id text references trip.people (id) on delete cascade,
  expires_at bigint not null
);

create table trip.login_guard (
  key text primary key,
  fails integer not null default 0,
  locks integer not null default 0,
  locked_until bigint not null default 0
);

create table trip.cities (
  id integer generated always as identity primary key,
  name text not null,
  name_key text not null unique,
  -- Foto mit Quelle; leer, wenn zu einer vorgeschlagenen Stadt keins gefunden wurde
  photo_url text,
  photo_credit text,
  photo_link text,
  proposed_by text unique references trip.people (id)
);

create table trip.city_votes (
  city_id integer not null references trip.cities (id) on delete cascade,
  person_id text not null references trip.people (id),
  primary key (city_id, person_id)
);

create table trip.date_votes (
  weekend text not null,
  person_id text not null references trip.people (id),
  primary key (weekend, person_id)
);

create table trip.interest_votes (
  interest text not null,
  person_id text not null references trip.people (id),
  primary key (interest, person_id)
);

create table trip.ideas (
  id integer generated always as identity primary key,
  title text not null,
  url text not null,
  -- Vorschaubild der verlinkten Seite, falls sie eins anbietet
  image_url text,
  category text not null,
  city_id integer not null references trip.cities (id),
  person_id text not null references trip.people (id)
);

alter table trip.people enable row level security;
alter table trip.sessions enable row level security;
alter table trip.login_guard enable row level security;
alter table trip.cities enable row level security;
alter table trip.city_votes enable row level security;
alter table trip.date_votes enable row level security;
alter table trip.interest_votes enable row level security;
alter table trip.ideas enable row level security;

-- Dieselben IDs wie PEOPLE in functions/_shared/trip.ts
insert into trip.people (id) values ('andy-r'), ('paul'), ('lars'), ('jan'), ('timo'), ('andy-ue');
insert into trip.cities (name, name_key, photo_url, photo_credit, photo_link) values
  ('Wien', 'wien', 'https://images.unsplash.com/photo-1516550893923-42d28e5677af', 'Jacek Dylag, Unsplash', 'https://unsplash.com/photos/st-stephens-cathedral-skyline-in-vienna-5SjAaqqCCmY'),
  ('Barcelona', 'barcelona', 'https://images.unsplash.com/photo-1758471206484-0eaa2568320c', 'Salma Abdelnaby, Unsplash', 'https://unsplash.com/photos/u5DXeHhcQUc');
