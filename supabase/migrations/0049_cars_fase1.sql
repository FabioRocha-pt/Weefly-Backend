-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly Pro Cars · Fase 1 simplificada (CAR1-00 a CAR1-07)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- "Uma empresa de carros é um agente com o produto Carros ligado. Mesmo login,
-- mesmo backoffice de agente em pro.weefly.africa."
--
-- A empresa de carros é uma linha de `partners`, como qualquer outra empresa.
-- O que a deixa vender carros é `cars` em `partners.agent_menus`, o mecanismo
-- que já existe (o menu Carros com "Brevemente"). Não há login nem equipa
-- próprios: a conta é a da `bo_allowlist`, convidada como todas.
--
-- D-4 · só tabelas novas e um campo novo por empresa:
--
--   partners.is_test            CAR1-07 · "empresa de teste": fora do /carros
--   local_partner_requests      CAR1-00 · o pedido de parceiro local
--   local_partner_documents     CAR1-00 · os documentos do pedido (opcionais)
--   local_partner_log           CAR1-00, CAR1-01 · cada decisão e cada
--                               mudança de produtos, com data e autor
--   car_shops                   CAR1-03 · as lojas
--   car_vehicles                CAR1-04 · a frota
--   car_vehicle_photos          CAR1-04 · 3 a 12 fotos, a primeira é a capa
--   car_vehicle_documents       CAR1-04 · validade do seguro e da inspeção
--   car_storefronts             CAR1-05 · a montra própria (opcional)
--   car_public (view)           CAR1-05, CAR1-06 · o que o público pode ver
--
-- Quem escreve é sempre a service role, depois de a server action verificar a
-- sessão; as políticas são só de leitura. Nada do que serve as passagens lê
-- estas tabelas.
--
-- Depende da 0020 (partners) e da 0026 (is_cross_partner, is_bo_allowed,
-- current_partner_id). Idempotente.
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0049_cars_fase1.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1 · o campo novo por empresa ────────────────────────────────────────────

alter table public.partners
  add column if not exists is_test boolean not null default false;

comment on column public.partners.is_test is
  'CAR1-07 · empresa de teste ou demonstração: os carros dela não aparecem em /carros e a montra leva noindex e a faixa "Empresa de demonstração".';

-- ── 2 · o pedido de parceiro local ──────────────────────────────────────────

create table if not exists public.local_partner_requests (
  id                     uuid primary key default gen_random_uuid(),
  status                 text not null default 'pending',
  -- Nulo: criado pelo Admin WeeFly.
  registered_by_partner  uuid references public.partners (id) on delete set null,
  registered_by_email    text not null,
  country                text not null,

  commercial_name        text not null,
  legal_name             text not null,
  nif                    text not null,
  city                   text not null,
  address                text not null,
  contact_name           text not null,
  contact_email          text not null,
  contact_phone          text not null,
  products               text[] not null default array['cars'],
  notes                  text,

  decision_note          text,
  decided_by_email       text,
  decided_at             timestamptz,
  approved_products      text[],
  partner_id             uuid references public.partners (id) on delete set null,
  -- CAR1-00 · o lembrete ao fim de 7 dias pendente. O pedido nunca caduca.
  reminded_at            timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint local_partner_requests_status_check
    check (status in ('pending', 'more_data', 'approved', 'rejected')),
  constraint local_partner_requests_country_check check (country ~ '^[A-Z]{2}$'),
  -- Nesta fase só se pede Carros.
  constraint local_partner_requests_products_check
    check (cardinality(products) >= 1 and products <@ array['cars']),
  constraint local_partner_requests_approved_products_check
    check (approved_products is null
           or approved_products <@ array['flights', 'cars', 'houses', 'experiences', 'food']),
  -- Recusar e pedir mais dados levam sempre o motivo ou o que falta.
  constraint local_partner_requests_note check (
    status not in ('rejected', 'more_data') or char_length(btrim(coalesce(decision_note, ''))) >= 3),
  constraint local_partner_requests_approved_has_partner check (
    status <> 'approved' or partner_id is not null)
);

create index if not exists local_partner_requests_status_idx
  on public.local_partner_requests (status, created_at desc);
create index if not exists local_partner_requests_partner_idx
  on public.local_partner_requests (registered_by_partner, created_at desc);
create index if not exists local_partner_requests_country_idx
  on public.local_partner_requests (country, created_at desc);
create unique index if not exists local_partner_requests_created_partner_key
  on public.local_partner_requests (partner_id) where partner_id is not null;

drop trigger if exists local_partner_requests_touch on public.local_partner_requests;
create trigger local_partner_requests_touch
  before update on public.local_partner_requests
  for each row execute function public.touch_updated_at();

comment on table public.local_partner_requests is
  'CAR1-00 · o pedido de um parceiro local (por exemplo uma empresa de aluguer de carros), criado pelo agente de país ou pelo Admin WeeFly. Pendente até o Admin aprovar, recusar ou pedir mais dados. Nunca caduca.';

create table if not exists public.local_partner_documents (
  id                 uuid primary key default gen_random_uuid(),
  request_id         uuid not null references public.local_partner_requests (id) on delete cascade,
  kind               text not null,
  path               text not null,
  file_name          text not null,
  mime               text not null,
  size_bytes         integer not null,
  uploaded_by_email  text not null,
  created_at         timestamptz not null default now(),
  constraint local_partner_documents_kind_check
    check (kind in ('commercial_registry', 'licence', 'insurance'))
);

create index if not exists local_partner_documents_request_idx
  on public.local_partner_documents (request_id, created_at);

create table if not exists public.local_partner_log (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid references public.local_partner_requests (id) on delete cascade,
  partner_id   uuid references public.partners (id) on delete cascade,
  action       text not null,
  note         text,
  detail       jsonb,
  actor_email  text not null,
  created_at   timestamptz not null default now()
);

create index if not exists local_partner_log_request_idx on public.local_partner_log (request_id, created_at);
create index if not exists local_partner_log_partner_idx on public.local_partner_log (partner_id, created_at);

comment on table public.local_partner_log is
  'CAR1-00, CAR1-01 · cada passo de um pedido de parceiro local e cada mudança dos produtos de uma empresa: quem, quando, o quê. Só se acrescenta.';

create or replace function public.local_partner_log_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'o registo não se altera nem se apaga' using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists local_partner_log_immutable on public.local_partner_log;
create trigger local_partner_log_immutable
  before update on public.local_partner_log
  for each row execute function public.local_partner_log_immutable();

-- ── 3 · quem gere os carros de uma empresa ──────────────────────────────────

-- A sessão é desta empresa, a empresa está ativa e tem o produto Carros
-- ligado, e os menus da pessoa (se estreitados) incluem Carros. É a única
-- porta das políticas abaixo.
create or replace function public.car_can_manage(p_partner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_bo_allowed()
     and public.current_partner_id() = p_partner
     and exists (
       select 1 from public.partners p
        where p.id = p_partner and p.status = 'active' and 'cars' = any (p.agent_menus))
     and exists (
       select 1
         from public.bo_allowlist a
         join auth.users u on lower(u.email) = lower(a.email)
        where u.id = auth.uid()
          and a.active
          and (a.agent_menus is null or 'cars' = any (a.agent_menus)));
$$;

revoke all on function public.car_can_manage(uuid) from public;
grant execute on function public.car_can_manage(uuid) to authenticated, service_role;

-- ── 4 · as lojas (CAR1-03) ──────────────────────────────────────────────────

create table if not exists public.car_shops (
  id             uuid primary key default gen_random_uuid(),
  partner_id     uuid not null references public.partners (id) on delete cascade,
  name           text not null,
  address        text,
  -- Ilha ou cidade.
  region         text not null,
  phone          text,
  opening_hours  text,
  is_airport     boolean not null default false,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint car_shops_name_check check (char_length(btrim(name)) >= 2),
  constraint car_shops_region_check check (char_length(btrim(region)) >= 2)
);

create index if not exists car_shops_partner_idx on public.car_shops (partner_id, name);

drop trigger if exists car_shops_touch on public.car_shops;
create trigger car_shops_touch
  before update on public.car_shops
  for each row execute function public.touch_updated_at();

-- ── 5 · a frota (CAR1-04) ───────────────────────────────────────────────────

create table if not exists public.car_vehicles (
  id                uuid primary key default gen_random_uuid(),
  partner_id        uuid not null references public.partners (id) on delete cascade,
  -- "Cada carro pertence a uma loja."
  shop_id           uuid not null references public.car_shops (id) on delete restrict,

  brand             text not null,
  model             text not null,
  year              integer not null,
  plate             text not null,
  color             text,
  category          text not null,
  transmission      text not null,
  fuel              text not null,
  seats             integer not null,
  doors             integer not null,
  bags              integer not null default 0,
  air_conditioning  boolean not null default true,

  currency          text not null default 'CVE',
  price_day         numeric(12, 2),
  min_days          integer not null default 1,
  deposit           numeric(12, 2),
  km_unlimited      boolean not null default true,
  km_per_day        integer,
  min_driver_age    integer not null default 21,

  status            text not null default 'hidden',
  on_storefront     boolean not null default false,
  on_weefly         boolean not null default false,

  created_by_email  text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint car_vehicles_brand_check check (char_length(btrim(brand)) >= 1),
  constraint car_vehicles_model_check check (char_length(btrim(model)) >= 1),
  constraint car_vehicles_year_check check (year between 1980 and 2100),
  constraint car_vehicles_plate_shape check (plate ~ '^[A-Z0-9]{3,12}$'),
  -- As categorias são fixas.
  constraint car_vehicles_category_check
    check (category in ('economy', 'compact', 'suv', '4x4', 'van', 'luxury')),
  constraint car_vehicles_transmission_check check (transmission in ('manual', 'automatic')),
  constraint car_vehicles_fuel_check check (fuel in ('petrol', 'diesel', 'hybrid', 'electric')),
  constraint car_vehicles_seats_check check (seats between 1 and 60),
  constraint car_vehicles_doors_check check (doors between 1 and 6),
  constraint car_vehicles_bags_check check (bags between 0 and 20),
  constraint car_vehicles_currency_check check (currency in ('CVE', 'EUR', 'USD')),
  constraint car_vehicles_price_check check (price_day is null or price_day >= 0),
  constraint car_vehicles_min_days_check check (min_days between 1 and 365),
  constraint car_vehicles_deposit_check check (deposit is null or deposit >= 0),
  constraint car_vehicles_km_check check (km_unlimited or (km_per_day is not null and km_per_day > 0)),
  constraint car_vehicles_age_check check (min_driver_age between 16 and 99),
  constraint car_vehicles_status_check check (status in ('available', 'hidden', 'maintenance'))
);

-- A matrícula é única dentro da empresa.
create unique index if not exists car_vehicles_partner_plate_key on public.car_vehicles (partner_id, plate);
create index if not exists car_vehicles_partner_idx on public.car_vehicles (partner_id, status);
create index if not exists car_vehicles_shop_idx on public.car_vehicles (shop_id);

drop trigger if exists car_vehicles_touch on public.car_vehicles;
create trigger car_vehicles_touch
  before update on public.car_vehicles
  for each row execute function public.touch_updated_at();

-- A loja do carro é da mesma empresa.
create or replace function public.car_vehicle_shop_same_partner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from public.car_shops s where s.id = new.shop_id and s.partner_id = new.partner_id) then
    raise exception 'a loja não é desta empresa' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists car_vehicle_shop_same_partner on public.car_vehicles;
create trigger car_vehicle_shop_same_partner
  before insert or update of shop_id, partner_id on public.car_vehicles
  for each row execute function public.car_vehicle_shop_same_partner();

create table if not exists public.car_vehicle_photos (
  id          uuid primary key default gen_random_uuid(),
  vehicle_id  uuid not null references public.car_vehicles (id) on delete cascade,
  path        text not null,
  url         text not null,
  -- A primeira (a posição mais baixa) é a capa.
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists car_vehicle_photos_vehicle_idx on public.car_vehicle_photos (vehicle_id, position, created_at);

-- No máximo 12 fotos por carro.
create or replace function public.car_vehicle_photos_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.car_vehicle_photos p where p.vehicle_id = new.vehicle_id) >= 12 then
    raise exception 'um carro tem no máximo 12 fotos' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists car_vehicle_photos_limit on public.car_vehicle_photos;
create trigger car_vehicle_photos_limit
  before insert on public.car_vehicle_photos
  for each row execute function public.car_vehicle_photos_limit();

create table if not exists public.car_vehicle_documents (
  id           uuid primary key default gen_random_uuid(),
  vehicle_id   uuid not null references public.car_vehicles (id) on delete cascade,
  kind         text not null,
  valid_until  date not null,
  updated_at   timestamptz not null default now(),
  constraint car_vehicle_documents_kind_check check (kind in ('insurance', 'inspection'))
);

create unique index if not exists car_vehicle_documents_vehicle_kind_key
  on public.car_vehicle_documents (vehicle_id, kind);

-- ── 6 · a montra própria (CAR1-05) ──────────────────────────────────────────

create table if not exists public.car_storefronts (
  partner_id       uuid primary key references public.partners (id) on delete cascade,
  enabled          boolean not null default false,
  commercial_name  text,
  logo_url         text,
  cover_url        text,
  color_primary    text not null default '#0F172A',
  about            text,
  phone            text,
  whatsapp         text,
  email            text,
  opening_hours    text,
  -- Domínio próprio: opcional, e só o Admin WeeFly o escreve.
  custom_domain    text,
  updated_at       timestamptz not null default now(),
  constraint car_storefronts_color_hex check (color_primary ~ '^#[0-9a-fA-F]{6}$')
);

drop trigger if exists car_storefronts_touch on public.car_storefronts;
create trigger car_storefronts_touch
  before update on public.car_storefronts
  for each row execute function public.touch_updated_at();

-- ── 7 · o que o público pode ver (CAR1-05, CAR1-06) ─────────────────────────
--
-- "Só fica público com 3 fotos, preço e documentos válidos." E "no dia em que
-- caduca, o carro sai sozinho de todas as montras": a validade é comparada com
-- o dia de hoje em cada leitura, sem depender de uma tarefa agendada.

create or replace view public.car_public as
select v.id,
       v.partner_id,
       v.shop_id,
       v.brand,
       v.model,
       v.year,
       v.color,
       v.category,
       v.transmission,
       v.fuel,
       v.seats,
       v.doors,
       v.bags,
       v.air_conditioning,
       v.currency,
       v.price_day,
       v.min_days,
       v.deposit,
       v.km_unlimited,
       v.km_per_day,
       v.min_driver_age,
       v.on_storefront,
       v.on_weefly,
       v.updated_at,
       s.name        as shop_name,
       s.region      as shop_region,
       s.is_airport  as shop_is_airport,
       p.slug        as partner_slug,
       p.commercial_name as partner_name,
       p.country     as partner_country,
       p.is_test     as partner_is_test
  from public.car_vehicles v
  join public.partners p on p.id = v.partner_id
  join public.car_shops s on s.id = v.shop_id
 where v.status = 'available'
   and v.price_day is not null and v.price_day > 0
   and p.status = 'active'
   and 'cars' = any (p.agent_menus)
   and (select count(*) from public.car_vehicle_photos ph where ph.vehicle_id = v.id) >= 3
   and exists (select 1 from public.car_vehicle_documents d
                where d.vehicle_id = v.id and d.kind = 'insurance' and d.valid_until >= current_date)
   and exists (select 1 from public.car_vehicle_documents d
                where d.vehicle_id = v.id and d.kind = 'inspection' and d.valid_until >= current_date);

comment on view public.car_public is
  'CAR1-05, CAR1-06 · os carros que o público pode ver: Disponível, com preço, 3 fotos e seguro e inspeção válidos hoje, de uma empresa ativa com o produto Carros. Lida só pela service role.';

revoke all on public.car_public from public, anon, authenticated;
grant select on public.car_public to service_role;

-- ── 8 · RLS: só leitura, e só da própria empresa ────────────────────────────

alter table public.local_partner_requests  enable row level security;
alter table public.local_partner_documents enable row level security;
alter table public.local_partner_log       enable row level security;
alter table public.car_shops               enable row level security;
alter table public.car_vehicles            enable row level security;
alter table public.car_vehicle_photos      enable row level security;
alter table public.car_vehicle_documents   enable row level security;
alter table public.car_storefronts         enable row level security;

-- O pedido: o Admin WeeFly e o agente de país que o fez. O parceiro local
-- criado não o vê ("o agente vê o estado mas não entra no backoffice do
-- parceiro", e o contrário também).
drop policy if exists local_partner_requests_select on public.local_partner_requests;
create policy local_partner_requests_select on public.local_partner_requests
  for select to authenticated
  using (
    public.is_cross_partner()
    or (registered_by_partner is not null
        and registered_by_partner = public.current_partner_id()
        and public.is_bo_allowed())
  );

drop policy if exists local_partner_documents_select on public.local_partner_documents;
create policy local_partner_documents_select on public.local_partner_documents
  for select to authenticated
  using (exists (select 1 from public.local_partner_requests r where r.id = request_id));

drop policy if exists local_partner_log_select on public.local_partner_log;
create policy local_partner_log_select on public.local_partner_log
  for select to authenticated
  using (
    public.is_cross_partner()
    or (request_id is not null
        and exists (select 1 from public.local_partner_requests r where r.id = request_id))
  );

drop policy if exists car_shops_select on public.car_shops;
create policy car_shops_select on public.car_shops
  for select to authenticated
  using (public.car_can_manage(partner_id) or public.is_cross_partner());

drop policy if exists car_vehicles_select on public.car_vehicles;
create policy car_vehicles_select on public.car_vehicles
  for select to authenticated
  using (public.car_can_manage(partner_id) or public.is_cross_partner());

drop policy if exists car_vehicle_photos_select on public.car_vehicle_photos;
create policy car_vehicle_photos_select on public.car_vehicle_photos
  for select to authenticated
  using (exists (select 1 from public.car_vehicles v where v.id = vehicle_id));

drop policy if exists car_vehicle_documents_select on public.car_vehicle_documents;
create policy car_vehicle_documents_select on public.car_vehicle_documents
  for select to authenticated
  using (exists (select 1 from public.car_vehicles v where v.id = vehicle_id));

drop policy if exists car_storefronts_select on public.car_storefronts;
create policy car_storefronts_select on public.car_storefronts
  for select to authenticated
  using (public.car_can_manage(partner_id) or public.is_cross_partner());

revoke all on public.local_partner_requests, public.local_partner_documents, public.local_partner_log,
              public.car_shops, public.car_vehicles, public.car_vehicle_photos,
              public.car_vehicle_documents, public.car_storefronts
  from anon;
revoke insert, update, delete, truncate
  on public.local_partner_requests, public.local_partner_documents, public.local_partner_log,
     public.car_shops, public.car_vehicles, public.car_vehicle_photos,
     public.car_vehicle_documents, public.car_storefronts
  from authenticated;

-- ── 9 · os ficheiros ────────────────────────────────────────────────────────

-- Os documentos do pedido: privados, lidos por link assinado depois de a
-- server action verificar quem pede.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('local-partner-docs', 'local-partner-docs', false, 8388608,
        array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 8388608,
      allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg'];

-- As fotos dos carros e a marca da montra (logótipo, capa): público.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cars', 'cars', true, 4194304,
        array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 4194304,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

commit;

notify pgrst, 'reload schema';
