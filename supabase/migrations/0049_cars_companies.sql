-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly Pro Cars · Fase A, parte 1 (A1 a A6) — empresas de aluguer de carros
-- ═══════════════════════════════════════════════════════════════════════════
--
-- "Cada empresa é autónoma: marca, subdomínio, equipa, frota, clientes."
-- "A empresa A nunca vê dados da empresa B. Garantido por regras de acesso na
-- base de dados (RLS), não só nos ecrãs."
--
-- As empresas de carros vivem em tabelas próprias (`car_*`), fora de
-- `partners` e da `bo_allowlist`: nada do que serve as passagens as lê, e por
-- isso nada do que está em produção muda de comportamento. O que toca no que
-- existe, e só isto:
--
--   1. `partners.cars_registrar` — coluna nova, desligada: o parceiro de país
--      a quem o Dominik deixa registar empresas de carros (A1).
--   2. `create_pro_account()` — uma conta criada para a equipa de uma empresa
--      de carros (ou, mais tarde, um WeeFly ID) deixa de aparecer como pedido
--      de empresa pendente no Admin → Contas. O sinal é
--      `app_metadata.weefly_account`, que só a service role escreve.
--   3. Um subdomínio não pode ser de um parceiro e de uma empresa de carros ao
--      mesmo tempo: um trigger em cada lado.
--
-- Quem escreve é sempre a service role, depois de a server action verificar a
-- sessão; as políticas são só de leitura.
--
--   car_company_requests   A1 · o registo, pendente até o Dominik decidir
--   car_company_documents  A1 · os documentos do registo (bucket privado)
--   car_company_log        A2 · "tudo registado": cada passo do registo
--   car_companies          A2, A3 · a empresa, o subdomínio, o plano e a marca
--   car_staff              A5 · a equipa, com função, lojas e password temporária
--   car_shops              A6 · as lojas
--   car_audit              A5 · a auditoria da empresa
--
-- Depende da 0020 (partners), da 0025 (create_pro_account) e da 0026
-- (is_cross_partner, is_bo_allowed). Idempotente.
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0049_cars_companies.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1 · a permissão do parceiro de país ─────────────────────────────────────

alter table public.partners
  add column if not exists cars_registrar boolean not null default false;

comment on column public.partners.cars_registrar is
  'Cars A1 · o parceiro de país pode registar empresas de aluguer de carros. Ligado pelo Admin WeeFly.';

-- ── 2 · as empresas ─────────────────────────────────────────────────────────

create table if not exists public.car_companies (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null,
  status               text not null default 'active',
  suspend_reason       text,
  plan                 text,
  parent_partner_id    uuid references public.partners (id) on delete set null,
  is_demo              boolean not null default false,

  commercial_name      text not null,
  legal_name           text,
  nif                  text,
  commercial_registry  text,
  licence_number       text,
  licence_valid_until  date,
  country              text,
  region               text,
  city                 text,
  address              text,
  contact_name         text,
  contact_role         text,
  contact_email        text,
  contact_phone        text,
  public_email         text,
  public_phone         text,
  public_whatsapp      text,

  -- A3 · a marca
  logo_url             text,
  icon_url             text,
  cover_url            text,
  color_primary        text not null default '#0F172A',
  color_secondary      text not null default '#F97316',
  about                text,
  opening_hours        text,
  socials              jsonb not null default '{}'::jsonb,
  default_locale       text not null default 'pt',
  powered_by_weefly    boolean not null default true,

  created_by_email     text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint car_companies_slug_shape check (slug ~ '^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])$'),
  constraint car_companies_slug_reserved check (slug not in
    ('pro', 'www', 'admin', 'api', 'mail', 'dev', 'app', 'pc', 'static', 'assets', 'concierge')),
  constraint car_companies_status_check check (status in ('active', 'suspended')),
  constraint car_companies_plan_check check (plan is null or plan in ('base', 'pro', 'app')),
  constraint car_companies_primary_hex check (color_primary ~ '^#[0-9a-fA-F]{6}$'),
  constraint car_companies_secondary_hex check (color_secondary ~ '^#[0-9a-fA-F]{6}$'),
  constraint car_companies_locale_check check (default_locale in ('pt', 'en', 'fr'))
);

create unique index if not exists car_companies_slug_key on public.car_companies (slug);
create index if not exists car_companies_parent_idx on public.car_companies (parent_partner_id);

comment on table public.car_companies is
  'Cars A2/A3 · uma empresa de aluguer de carros: subdomínio, plano e marca. Criada ao aprovar um registo.';

-- Um subdomínio é de uma só casa: parceiro ou empresa de carros.
create or replace function public.car_companies_slug_free()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.partners p where p.slug = new.slug) then
    raise exception 'o subdomínio % já é de um parceiro', new.slug using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists car_companies_slug_free on public.car_companies;
create trigger car_companies_slug_free
  before insert or update of slug on public.car_companies
  for each row execute function public.car_companies_slug_free();

create or replace function public.partners_slug_not_car()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (select 1 from public.car_companies c where c.slug = new.slug) then
    raise exception 'o subdomínio % já é de uma empresa de carros', new.slug using errcode = 'unique_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists partners_slug_not_car on public.partners;
create trigger partners_slug_not_car
  before insert or update of slug on public.partners
  for each row execute function public.partners_slug_not_car();

drop trigger if exists car_companies_touch on public.car_companies;
create trigger car_companies_touch
  before update on public.car_companies
  for each row execute function public.touch_updated_at();

-- ── 3 · o registo ───────────────────────────────────────────────────────────

create table if not exists public.car_company_requests (
  id                     uuid primary key default gen_random_uuid(),
  status                 text not null default 'pending',
  registered_by_partner  uuid references public.partners (id) on delete set null,
  registered_by_email    text not null,

  commercial_name        text not null,
  legal_name             text not null,
  nif                    text not null,
  commercial_registry    text,
  licence_number         text,
  licence_valid_until    date,
  country                text not null,
  region                 text,
  city                   text not null,
  address                text not null,
  contact_name           text not null,
  contact_role           text,
  contact_email          text not null,
  contact_phone          text not null,
  public_email           text,
  public_phone           text,
  public_whatsapp        text,
  cars_count             integer,
  shops_count            integer,
  desired_slug           text,
  notes                  text,

  decision_note          text,
  decided_by_email       text,
  decided_at             timestamptz,
  company_id             uuid references public.car_companies (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint car_company_requests_status_check
    check (status in ('pending', 'more_docs', 'approved', 'rejected')),
  constraint car_company_requests_counts check (
    (cars_count is null or cars_count >= 0) and (shops_count is null or shops_count >= 0)),
  -- Recusar e pedir documentos levam sempre o motivo ou o que falta.
  constraint car_company_requests_note check (
    status not in ('rejected', 'more_docs') or char_length(btrim(coalesce(decision_note, ''))) >= 3),
  constraint car_company_requests_approved_has_company check (
    status <> 'approved' or company_id is not null)
);

create index if not exists car_company_requests_status_idx
  on public.car_company_requests (status, created_at desc);
create index if not exists car_company_requests_partner_idx
  on public.car_company_requests (registered_by_partner, created_at desc);

drop trigger if exists car_company_requests_touch on public.car_company_requests;
create trigger car_company_requests_touch
  before update on public.car_company_requests
  for each row execute function public.touch_updated_at();

comment on table public.car_company_requests is
  'Cars A1/A2 · o registo de uma empresa de carros, feito pelo parceiro de país ou pelo Admin WeeFly. Pendente até o Admin aprovar, recusar ou pedir documentos.';

create table if not exists public.car_company_documents (
  id                 uuid primary key default gen_random_uuid(),
  request_id         uuid not null references public.car_company_requests (id) on delete cascade,
  kind               text not null,
  path               text not null,
  file_name          text not null,
  mime               text not null,
  size_bytes         integer not null,
  uploaded_by_email  text not null,
  created_at         timestamptz not null default now(),
  constraint car_company_documents_kind_check
    check (kind in ('commercial_registry', 'licence', 'fleet_insurance', 'contact_id', 'other'))
);

create index if not exists car_company_documents_request_idx
  on public.car_company_documents (request_id, created_at);

create table if not exists public.car_company_log (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid references public.car_company_requests (id) on delete cascade,
  company_id   uuid references public.car_companies (id) on delete cascade,
  action       text not null,
  note         text,
  detail       jsonb,
  actor_email  text not null,
  created_at   timestamptz not null default now()
);

create index if not exists car_company_log_request_idx on public.car_company_log (request_id, created_at);
create index if not exists car_company_log_company_idx on public.car_company_log (company_id, created_at);

comment on table public.car_company_log is
  'Cars A2 · cada passo do registo e da vida da empresa: quem, quando, o quê. Só se acrescenta.';

-- ── 4 · as lojas ────────────────────────────────────────────────────────────

create table if not exists public.car_shops (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.car_companies (id) on delete cascade,
  name        text not null,
  address     text,
  region      text,
  phone       text,
  opening_hours text,
  is_airport  boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint car_shops_name_check check (char_length(btrim(name)) >= 2)
);

create index if not exists car_shops_company_idx on public.car_shops (company_id, name);

drop trigger if exists car_shops_touch on public.car_shops;
create trigger car_shops_touch
  before update on public.car_shops
  for each row execute function public.touch_updated_at();

-- ── 5 · a equipa ────────────────────────────────────────────────────────────

create table if not exists public.car_staff (
  id                        uuid primary key default gen_random_uuid(),
  company_id                uuid not null references public.car_companies (id) on delete cascade,
  user_id                   uuid not null,
  email                     text not null,
  name                      text not null,
  role                      text not null,
  -- Vazio: todas as lojas.
  shop_ids                  uuid[] not null default '{}',
  active                    boolean not null default true,
  must_change_password      boolean not null default false,
  temp_password_expires_at  timestamptz,
  invited_by_email          text,
  last_login_at             timestamptz,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint car_staff_role_check check (role in ('admin', 'fleet', 'desk', 'reader')),
  constraint car_staff_email_lower check (email = lower(btrim(email)))
);

create unique index if not exists car_staff_company_email_key on public.car_staff (company_id, email);
create unique index if not exists car_staff_company_user_key on public.car_staff (company_id, user_id);
create index if not exists car_staff_user_idx on public.car_staff (user_id);

drop trigger if exists car_staff_touch on public.car_staff;
create trigger car_staff_touch
  before update on public.car_staff
  for each row execute function public.touch_updated_at();

comment on table public.car_staff is
  'Cars A5 · a equipa de uma empresa de carros. Administrador, Gestor de frota, Balcão ou Leitura; desativar mantém a linha e o histórico.';

create table if not exists public.car_audit (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.car_companies (id) on delete cascade,
  actor_user_id  uuid,
  actor_email    text not null,
  action         text not null,
  target         text,
  before         jsonb,
  after          jsonb,
  created_at     timestamptz not null default now()
);

create index if not exists car_audit_company_idx on public.car_audit (company_id, created_at desc);

-- A auditoria e o registo só se acrescentam.
create or replace function public.car_log_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'o registo não se altera nem se apaga' using errcode = 'restrict_violation';
end;
$$;

drop trigger if exists car_audit_immutable on public.car_audit;
create trigger car_audit_immutable
  before update on public.car_audit
  for each row execute function public.car_log_immutable();

drop trigger if exists car_company_log_immutable on public.car_company_log;
create trigger car_company_log_immutable
  before update on public.car_company_log
  for each row execute function public.car_log_immutable();

-- ── 6 · quem é quem ─────────────────────────────────────────────────────────

-- A função da sessão nesta empresa; nulo se não é da equipa, se foi desativada
-- ou se a empresa está suspensa. É a única porta das políticas abaixo.
create or replace function public.car_role(p_company uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.role
    from public.car_staff s
    join public.car_companies c on c.id = s.company_id
   where s.company_id = p_company
     and s.user_id = auth.uid()
     and s.active
     and c.status = 'active';
$$;

revoke all on function public.car_role(uuid) from public;
grant execute on function public.car_role(uuid) to authenticated, service_role;

-- Convidar alguém que já tem conta (noutra empresa, ou no WeeFly Pro): a
-- server action precisa do `id` dessa conta. Só a service role pergunta.
create or replace function public.car_user_by_email(p_email text)
returns table (user_id uuid, account_kind text)
language sql
stable
security definer
set search_path = public
as $$
  select u.id, coalesce(to_jsonb(u) -> 'raw_app_meta_data' ->> 'weefly_account', '')
    from auth.users u
   where lower(u.email) = lower(btrim(p_email))
   limit 1;
$$;

revoke all on function public.car_user_by_email(text) from public, anon, authenticated;
grant execute on function public.car_user_by_email(text) to service_role;

-- ── 7 · RLS: só leitura, e só da própria empresa ────────────────────────────

alter table public.car_companies         enable row level security;
alter table public.car_company_requests  enable row level security;
alter table public.car_company_documents enable row level security;
alter table public.car_company_log       enable row level security;
alter table public.car_shops             enable row level security;
alter table public.car_staff             enable row level security;
alter table public.car_audit             enable row level security;

-- A empresa: a equipa dela, o Admin WeeFly, e o parceiro de país que a registou.
drop policy if exists car_companies_select on public.car_companies;
create policy car_companies_select on public.car_companies
  for select to authenticated
  using (
    public.car_role(id) is not null
    or public.is_cross_partner()
    or (parent_partner_id is not null
        and parent_partner_id = public.current_partner_id()
        and public.is_bo_allowed())
  );

-- O registo: o Admin WeeFly e o parceiro que o fez.
drop policy if exists car_company_requests_select on public.car_company_requests;
create policy car_company_requests_select on public.car_company_requests
  for select to authenticated
  using (
    public.is_cross_partner()
    or (registered_by_partner is not null
        and registered_by_partner = public.current_partner_id()
        and public.is_bo_allowed())
  );

drop policy if exists car_company_documents_select on public.car_company_documents;
create policy car_company_documents_select on public.car_company_documents
  for select to authenticated
  using (exists (select 1 from public.car_company_requests r where r.id = request_id));

drop policy if exists car_company_log_select on public.car_company_log;
create policy car_company_log_select on public.car_company_log
  for select to authenticated
  using (
    public.is_cross_partner()
    or (request_id is not null
        and exists (select 1 from public.car_company_requests r where r.id = request_id))
  );

drop policy if exists car_shops_select on public.car_shops;
create policy car_shops_select on public.car_shops
  for select to authenticated
  using (public.car_role(company_id) is not null or public.is_cross_partner());

drop policy if exists car_staff_select on public.car_staff;
create policy car_staff_select on public.car_staff
  for select to authenticated
  using (public.car_role(company_id) is not null or public.is_cross_partner());

-- A auditoria: só o Administrador da empresa e o Admin WeeFly.
drop policy if exists car_audit_select on public.car_audit;
create policy car_audit_select on public.car_audit
  for select to authenticated
  using (public.car_role(company_id) = 'admin' or public.is_cross_partner());

revoke all on public.car_companies, public.car_company_requests, public.car_company_documents,
              public.car_company_log, public.car_shops, public.car_staff, public.car_audit
  from anon;
revoke insert, update, delete, truncate
  on public.car_companies, public.car_company_requests, public.car_company_documents,
     public.car_company_log, public.car_shops, public.car_staff, public.car_audit
  from authenticated;

-- ── 8 · os ficheiros ────────────────────────────────────────────────────────

-- Os documentos do registo: privados, lidos por link assinado depois de a
-- server action verificar quem pede.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('car-company-docs', 'car-company-docs', false, 8388608,
        array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 8388608,
      allowed_mime_types = array['application/pdf', 'image/png', 'image/jpeg'];

-- A marca (logótipo, ícone, capa) e, na parte 2, as fotos dos carros: público.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cars', 'cars', true, 4194304,
        array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do update
  set public = true,
      file_size_limit = 4194304,
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

-- ── 9 · as contas da equipa não são pedidos de empresa ──────────────────────
--
-- A função da 0025, igual, com uma saída no início: uma conta criada pela
-- service role com `app_metadata.weefly_account` (equipa de uma empresa de
-- carros; mais tarde, um WeeFly ID) não é um pedido de empresa do WeeFly Pro e
-- não entra em Admin → Contas. `to_jsonb(new)` para a função continuar a
-- correr numa base onde `auth.users` não tem a coluna.

create or replace function public.create_pro_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email   text := lower(coalesce(new.email, ''));
  v_partner uuid;
  v_master  boolean;
begin
  if coalesce(to_jsonb(new) -> 'raw_app_meta_data' ->> 'weefly_account', '') in ('car_staff', 'weefly_id') then
    return new;
  end if;

  select a.partner_id into v_partner
    from public.bo_allowlist a
   where lower(a.email) = v_email
     and a.active;

  -- PRO-02 · a conta master. O único email escrito numa regra, como na 0022,
  -- e só vale dentro do operador (o trigger `guard_pro_master` confirma).
  v_master := v_partner is not null
          and v_email = 'dominik@weefly.africa'
          and exists (select 1 from public.partners where id = v_partner and is_operator);

  insert into public.pro_accounts
    (user_id, email, company_hint, status, partner_id, is_master, decided_at)
  values (
    new.id,
    v_email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'company', '')), ''),
    case when v_partner is not null then 'approved' else 'pending' end,
    v_partner,
    v_master,
    case when v_partner is not null then now() end
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

commit;

notify pgrst, 'reload schema';
