-- =====================================================================
-- Freshikart · Complete Supabase Schema & Security Policies
-- Run this whole file once in Supabase > SQL Editor.
--
-- Security model:
--   * Customers, employees and admins sign in with Email OTP (Gmail SMTP)
--     or Google OAuth (via Supabase Auth).
--   * Every read/write of private data goes through Express /api/* routes
--     that verify the HttpOnly signed session cookie before using the service-role key.
--   * Row Level Security (RLS) is ENABLED on every table.
--   * Public unauthenticated writes are blocked on EVERY table.
--   * The ONLY public policy is SELECT on LIVE products (`is_live = true`).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Updated-at trigger helper ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- 1. profiles ----------
create table if not exists public.profiles (
  id            uuid primary key default gen_random_uuid(),
  firebase_uid  text unique,
  phone         text unique,
  name          text not null default '',
  email         text,
  address       text,
  lat           double precision,
  lng           double precision,
  avatar_url    text,
  role          text not null default 'customer' check (role in ('customer', 'employee', 'admin')),
  last_login    timestamptz,
  last_seen     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.profiles alter column phone drop not null;
create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_firebase_uid_idx on public.profiles (firebase_uid);
create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email))
  where email is not null;

-- ---------- 2. products ----------
create table if not exists public.products (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text,
  logo_url         text not null,
  gallery          text[] not null default '{}',
  discount_percent integer not null default 0 check (discount_percent between 0 and 90),
  base_grams       integer not null check (base_grams > 0),
  base_price       numeric(10, 2) not null check (base_price >= 0),
  is_live          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint products_gallery_max_3 check (cardinality(gallery) <= 3)
);
create index if not exists products_live_idx on public.products (is_live, created_at desc);

-- ---------- 3. cart_items ----------
create table if not exists public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  product_id  uuid not null references public.products (id) on delete cascade,
  grams       integer not null check (grams between 1 and 50000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, product_id)
);
create index if not exists cart_items_user_idx on public.cart_items (user_id);

-- ---------- 4. orders ----------
create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references public.profiles (id) on delete restrict,
  customer_name       text not null,
  phone               text not null,
  email               text,
  address             text not null,
  lat                 double precision,
  lng                 double precision,
  items               jsonb not null,
  total_items         integer not null check (total_items > 0),
  total_grams         integer not null check (total_grams > 0),
  total_amount        numeric(10, 2) not null check (total_amount >= 0),
  payment_method      text not null default 'COD' check (payment_method = 'COD'),
  status              text not null default 'placed'
                      check (status in ('placed', 'confirmed', 'packing', 'out_for_delivery', 'delivered', 'cancelled')),
  status_history      jsonb not null default '[]'::jsonb,
  cancel_reason       text,
  cancelled_by        uuid references public.profiles (id) on delete set null,
  cancelled_by_name   text,
  cancelled_by_role   text check (cancelled_by_role in ('customer', 'employee', 'admin')),
  cancelled_at        timestamptz,
  delivered_by        uuid references public.profiles (id) on delete set null,
  delivered_by_name   text,
  delivered_at        timestamptz,
  handled_by          uuid references public.profiles (id) on delete set null,
  proof_url           text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_handled_idx on public.orders (handled_by);

-- ---------- 5. notifications ----------
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  order_id    uuid references public.orders (id) on delete set null,
  title       text not null,
  body        text not null,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------- 6. refunds ----------
create table if not exists public.refunds (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  order_id         uuid references public.orders (id) on delete set null,
  amount           numeric(10, 2) not null check (amount > 0),
  message          text not null,
  payment_details  text not null,
  images           text[] not null default '{}',
  status           text not null default 'pending' check (status in ('pending', 'processed')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint refunds_images_1_to_2 check (cardinality(images) between 1 and 2)
);
create index if not exists refunds_user_idx on public.refunds (user_id, created_at desc);
create index if not exists refunds_status_idx on public.refunds (status, created_at desc);

-- ---------- 7. email_otps ----------
create table if not exists public.email_otps (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  otp_hash      text not null,
  expires_at    timestamptz not null,
  attempts      integer not null default 0 check (attempts between 0 and 5),
  last_sent_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create unique index if not exists email_otps_email_lower_uidx on public.email_otps (lower(email));
create index if not exists email_otps_expires_idx on public.email_otps (expires_at);

-- ---------- updated_at triggers ----------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'products', 'cart_items', 'orders', 'refunds'] loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t, t
    );
  end loop;
end $$;

-- ---------- Row Level Security (Strict Default Deny) ----------
alter table public.profiles       enable row level security;
alter table public.products       enable row level security;
alter table public.cart_items     enable row level security;
alter table public.orders         enable row level security;
alter table public.notifications  enable row level security;
alter table public.refunds        enable row level security;
alter table public.email_otps     enable row level security;

-- Public read ONLY for live products (guests can browse without logging in).
drop policy if exists "Anyone can read live products" on public.products;
create policy "Anyone can read live products"
  on public.products for select
  to anon, authenticated
  using (is_live = true);

-- Explicitly deny public/anon/authenticated direct writes to all tables.
-- email_otps has zero public policies (accessible only via server service-role key).
-- All mutations and private reads happen exclusively on the server after verifying the session cookie.

-- ---------- Realtime for live products ----------
do $$
begin
  alter publication supabase_realtime add table public.products;
exception
  when duplicate_object then null;
end $$;

-- ---------- Storage buckets (JPG/PNG/WebP only, max 3 MB = 3145728 bytes) ----------
-- Public read so product/refund/avatar <img> tags render cleanly.
-- Uploads happen ONLY through one-time signed upload URLs issued by /api/upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('refund-images',  'refund-images',  true, 3145728, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars',        'avatars',        true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- No INSERT/UPDATE/DELETE policies are created on storage.objects so browsers and
-- APKs cannot upload directly without a server-issued signed upload URL.
