-- ============================================================================
-- منصة الهليهي | قاعدة بيانات «ممالك الفصحى» وقسم الألعاب التعليمية (Supabase)
-- انسخ هذا الملف بالكامل وشغّله مرة واحدة في Supabase -> SQL Editor -> Run
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. جدول التحالفات (بحد أقصى 3 طلاب لكل تحالف، مسموح من أي صف أو مجموعة)
create table if not exists public.kingdom_alliances (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  emblem text not null default 'shield',
  banner_color text not null default '#14532D',
  leader_code text not null,
  max_members integer not null default 3 check (max_members between 2 and 3),
  trophies integer not null default 0,
  last_command text default 'لنبني مملكتنا بالعلم والقوة!',
  created_at timestamptz not null default now()
);

-- 2. جدول مدن اللاعبين (الطلاب)
create table if not exists public.kingdom_players (
  student_code text primary key,
  student_name text not null,
  grade text not null default 'الأول الإعدادي',
  group_name text default '',
  city_name text not null default 'مدينة الفصحى',
  gold integer not null default 350,
  food integer not null default 250,
  iron integer not null default 200,
  science_level integer not null default 1,
  castle_lvl integer not null default 1,
  farm_lvl integer not null default 1,
  forge_lvl integer not null default 1,
  market_lvl integer not null default 1,
  school_lvl integer not null default 1,
  barracks_lvl integer not null default 1,
  archers integer not null default 12,
  knights integer not null default 8,
  catapults integer not null default 2,
  alliance_id uuid references public.kingdom_alliances(id) on delete set null,
  shield_until timestamptz,
  trophies integer not null default 0,
  xp integer not null default 0,
  last_collect_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. جدول الأراضي والمقاطعات على خريطة العالم
create table if not exists public.kingdom_territories (
  id text primary key,
  name text not null,
  region_type text not null, -- oasis, plains, port, mountain, dunes, citadel
  pos_x numeric not null,
  pos_y numeric not null,
  owner_code text references public.kingdom_players(student_code) on delete set null,
  owner_name text default 'أرض محايدة',
  alliance_id uuid references public.kingdom_alliances(id) on delete set null,
  defense_power integer not null default 60,
  bonus_type text not null default 'gold', -- gold, food, iron, science
  bonus_value integer not null default 35,
  shield_until timestamptz,
  updated_at timestamptz not null default now()
);

-- 4. جدول السوق والتجارة بين الممالك
create table if not exists public.kingdom_trades (
  id uuid primary key default gen_random_uuid(),
  seller_code text not null references public.kingdom_players(student_code) on delete cascade,
  seller_name text not null,
  offer_resource text not null check (offer_resource in ('gold','food','iron')),
  offer_amount integer not null check (offer_amount > 0),
  want_resource text not null check (want_resource in ('gold','food','iron')),
  want_amount integer not null check (want_amount > 0),
  status text not null default 'open' check (status in ('open','completed','cancelled')),
  buyer_code text,
  created_at timestamptz not null default now()
);

-- 5. سجل المعارك والانتقام السريع
create table if not exists public.kingdom_battles (
  id uuid primary key default gen_random_uuid(),
  attacker_code text not null,
  attacker_name text not null,
  attacker_grade text not null,
  defender_code text,
  defender_name text default 'حامية محايدة',
  territory_id text references public.kingdom_territories(id) on delete set null,
  territory_name text not null,
  is_alliance_war boolean not null default false,
  won boolean not null,
  loot_gold integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. بنك الأسئلة والتحديات (مفصول حسب الصف والفرع والدرس)
create table if not exists public.kingdom_questions (
  id uuid primary key default gen_random_uuid(),
  grade text not null,
  branch text not null, -- نحو | إملاء | مفردات | تصويب
  lesson text default 'مراجعة عامة',
  question_text text not null,
  options_json jsonb not null,
  correct_index integer not null check (correct_index between 0 and 3),
  difficulty text not null default 'normal',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 7. إعدادات فتح/قفل الألعاب من لوحة التحكم
create table if not exists public.games_config (
  game_id text primary key,
  title text not null,
  enabled boolean not null default true,
  allowed_grades jsonb not null default '["الرابع الابتدائي","الخامس الابتدائي","السادس الابتدائي","الأول الإعدادي","الثاني الإعدادي","الثالث الإعدادي"]'::jsonb,
  season_name text not null default 'الموسم الأول',
  updated_at timestamptz not null default now()
);

-- تفعيل Row Level Security مع سياسات الوصول الأساسية لتطبيق الويب
alter table public.kingdom_alliances enable row level security;
alter table public.kingdom_players enable row level security;
alter table public.kingdom_territories enable row level security;
alter table public.kingdom_trades enable row level security;
alter table public.kingdom_battles enable row level security;
alter table public.kingdom_questions enable row level security;
alter table public.games_config enable row level security;

create policy "public_rw_alliances" on public.kingdom_alliances for all using (true) with check (true);
create policy "public_rw_players" on public.kingdom_players for all using (true) with check (true);
create policy "public_rw_territories" on public.kingdom_territories for all using (true) with check (true);
create policy "public_rw_trades" on public.kingdom_trades for all using (true) with check (true);
create policy "public_rw_battles" on public.kingdom_battles for all using (true) with check (true);
create policy "public_rw_questions" on public.kingdom_questions for all using (true) with check (true);
create policy "public_rw_games_config" on public.games_config for all using (true) with check (true);

-- بذر الأراضي الأولية على خريطة العالم
insert into public.kingdom_territories (id, name, region_type, pos_x, pos_y, defense_power, bonus_type, bonus_value) values
  ('t_citadel',  'القلعة الذهبية الكبرى', 'citadel',  50, 43, 180, 'gold',    120),
  ('t_oasis',    'واحة النخيل الزمردية',  'oasis',    26, 64, 70,  'food',    60),
  ('t_port',     'ميناء المرجان التجاري', 'port',     70, 62, 95,  'gold',    75),
  ('t_plains',   'سهول القمح الخصبة',     'plains',   57, 82, 65,  'food',    70),
  ('t_mountain', 'بوابة الجبل الحديدي',   'mountain', 71, 20, 110, 'iron',    80),
  ('t_dunes',    'قافلة كثبان الذهب',     'dunes',    18, 26, 85,  'gold',    65),
  ('t_waterfall','حصن الشلال العالي',     'mountain', 65, 32, 100, 'iron',    65),
  ('t_south',    'حصن الجنوب العريق',     'oasis',    14, 80, 75,  'science', 40)
on conflict (id) do nothing;

insert into public.games_config (game_id, title, enabled, season_name) values
  ('kingdoms', 'ممالك الفصحى', true, 'الموسم الأول')
on conflict (game_id) do nothing;
