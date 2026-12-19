create table if not exists public.photo_posts (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 60),
  comment text not null default '' check (char_length(comment) <= 120),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  image_path text not null,
  created_at timestamptz not null default now()
);
