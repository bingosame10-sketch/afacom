create table if not exists articles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text unique not null,
  excerpt text,
  content text not null,
  cover_image_url text,
  category text not null default 'Histoire Royale',
  read_time text not null default '',
  author jsonb not null default '{"name":"AFAC AHEAD","role":"Rédaction","avatar":""}'::jsonb,
  publish_date date,
  lead_paragraph text not null default '',
  historical_highlights text[] not null default '{}',
  historical_era text not null default '',
  region text not null default '',
  related_fabric text,
  tags text[] not null default '{}',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table articles add column if not exists slug text;
update articles
set slug = lower(regexp_replace(coalesce(title, 'article'), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || left(id::text, 8)
where slug is null or slug = '';
alter table articles alter column slug set not null;
create unique index if not exists articles_slug_key on articles (slug);
alter table articles add column if not exists published boolean not null default true;

alter table articles add column if not exists category text not null default 'Histoire Royale';
alter table articles add column if not exists read_time text not null default '';
alter table articles add column if not exists author jsonb not null default '{"name":"AFAC AHEAD","role":"Rédaction","avatar":""}'::jsonb;
alter table articles add column if not exists publish_date date;
alter table articles add column if not exists lead_paragraph text not null default '';
alter table articles add column if not exists historical_highlights text[] not null default '{}';
alter table articles add column if not exists historical_era text not null default '';
alter table articles add column if not exists region text not null default '';
alter table articles add column if not exists related_fabric text;
alter table articles add column if not exists tags text[] not null default '{}';

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10, 2) not null check (price >= 0),
  image_url text,
  stock integer not null default 0 check (stock >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists fashion_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  image_url text,
  category text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists site_settings (
  id text primary key,
  banner_images jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table articles enable row level security;
alter table products enable row level security;
alter table fashion_items enable row level security;
alter table forum_posts enable row level security;
alter table site_settings enable row level security;
alter table admin_users enable row level security;

drop policy if exists "Public can read published articles" on articles;
create policy "Public can read published articles"
  on articles for select using (published = true);

create policy "Public can read products"
  on products for select using (true);

create policy "Public can read fashion items"
  on fashion_items for select using (true);

create policy "Public can read forum posts"
  on forum_posts for select using (true);

create policy "Public can read site settings"
  on site_settings for select using (true);

create policy "Admins can read admin users"
  on admin_users for select using (auth.email() = email);