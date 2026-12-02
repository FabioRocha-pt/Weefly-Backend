-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · Eventos VIP (EVT-01 a EVT-14) · especificação de 2 de dezembro de 2026
-- ═══════════════════════════════════════════════════════════════════════════
--
-- "Nada do que existe muda. Os Eventos VIP acrescentam-se ao fluxo do
-- Concierge." Três tabelas novas e, no que já existe, só isto:
--
--   · `partners.channels` aceita um quarto canal, `EVT` (EVT-14). Desligado em
--     todas as empresas; ligado só no operador (a WeeFly Global).
--   · `booking_cases.event_id`, nula em todos os casos que já existem.
--   · um gatilho novo em `booking_cases` e outro em `case_payments`, que só
--     fazem alguma coisa quando o caso tem entradas de um evento.
--
-- O pedido de um evento entra pelo link público, por isso o canal do caso
-- continua `publico`: o que o distingue é o `event_id` (a etiqueta EVENTO).
--
-- EVT-07 · a contagem. Disponíveis = capacidade − retidas − emitidas. A
-- verificação e a criação das entradas fazem-se em `event_reserve_tickets`,
-- numa transação, com a linha do tipo de entrada bloqueada: dois pedidos ao
-- mesmo tempo para a última entrada, só um passa.
--
-- Uma retenção vencida deixa de contar no próprio instante em que vence (a
-- contagem olha para `held_until`), mesmo antes de o processo de 5 em 5
-- minutos (`event_release_expired`) lhe mudar o estado para Libertada.
--
-- Os estados da entrada seguem o caso sozinhos (gatilho, e não código em cada
-- ecrã, para que nenhum caminho do back-office fique de fora):
--
--   caso pago       → Retida passa a Paga
--   caso emitido    → Paga passa a Emitida (EVT-10 · primeiro o voo)
--   caso cancelado  → Retida/Paga passa a Libertada; Emitida passa a Anulada
--
-- Idempotente. Depende da 0003 (casos), 0020 (parceiros), 0026 (perfis) e
-- 0032 (canais).
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0045_events.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── EVT-14 · o canal Eventos VIP ────────────────────────────────────────────

alter table public.partners drop constraint if exists partners_channels_check;
alter table public.partners add constraint partners_channels_check
  check (channels <@ array['B2C', 'VIP', 'B2G', 'EVT']::text[]);

alter table public.product_sellers drop constraint if exists product_sellers_channels_check;
alter table public.product_sellers add constraint product_sellers_channels_check
  check (channels <@ array['B2C', 'VIP', 'B2G', 'EVT']::text[]);

comment on column public.partners.channels is
  'Os canais ligados: B2C (Público), VIP, B2G (Ministérios), EVT (Eventos VIP). Cada um é um menu no terminal de vendas.';

-- "Desligado por defeito em todas. Ligado só na WeeFly Global."
update public.partners
   set channels = array_append(channels, 'EVT')
 where is_operator
   and not ('EVT' = any (channels));

-- ── EVT-01 · EVT-03 · EVT-04 · o evento ─────────────────────────────────────

create table if not exists public.events (
  id                 uuid primary key default gen_random_uuid(),
  -- Quem vende (decisão 1). Os pedidos do evento caem na fila desta empresa.
  partner_id         uuid not null references public.partners (id) on delete restrict,
  name               text not null,
  slug               text not null,
  lineup             text,
  description        text,
  starts_on          date,
  ends_on            date,
  doors_time         time,
  city               text,
  airport            text,
  venue_name         text,
  venue_address      text,
  venue_map_url      text,
  cover_large        text,
  cover_small        text,
  -- Só interno: não aparece ao público.
  organiser_name     text,
  organiser_contact  text,
  min_age            smallint,
  -- R-2 · a moeda em que as entradas se vendem (uma por evento).
  currency           char(3) not null default 'EUR',
  -- R-3 · a política de cancelamento do organizador, mostrada no link.
  refund_policy      text,
  -- EVT-04 · como levantar a pulseira: { place, address, mapUrl, zone,
  -- instructions, phones: [..], hours: [{ day, from, to }] }.
  pickup             jsonb not null default '{}'::jsonb,
  -- Esgotado e Encerrado não se guardam: calculam-se (sem entradas
  -- disponíveis; depois da data de fim).
  status             text not null default 'draft'
                       check (status in ('draft', 'published', 'paused')),
  created_by         uuid references auth.users (id) on delete set null,
  created_by_email   text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint events_name_check     check (char_length(btrim(name)) between 2 and 160),
  constraint events_slug_check     check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  constraint events_airport_check  check (airport is null or airport ~ '^[A-Z]{3}$'),
  constraint events_dates_check    check (starts_on is null or ends_on is null or ends_on >= starts_on),
  constraint events_min_age_check  check (min_age is null or min_age between 0 and 99),
  constraint events_currency_check check (currency ~ '^[A-Z]{3}$'),
  -- EVT-01 · "não publica sem nome, datas, cidade, aeroporto e local".
  constraint events_published_complete check (
    status = 'draft'
    or (starts_on is not null and ends_on is not null
        and city is not null and airport is not null and venue_name is not null))
);

create unique index if not exists events_slug_key on public.events (slug);
create index if not exists events_partner_idx on public.events (partner_id, created_at desc);

drop trigger if exists events_touch_updated_at on public.events;
create trigger events_touch_updated_at
  before update on public.events
  for each row execute function public.touch_updated_at();

comment on table public.events is
  'EVT · eventos vendidos em pacote (voo + entrada) pelo link público /eventos/<slug>.';

-- ── EVT-02 · tipos de entrada ───────────────────────────────────────────────

create table if not exists public.event_ticket_types (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  name         text not null,
  description  text,
  -- Em unidades menores (cêntimos), como `case_payments.amount`.
  price        bigint not null check (price >= 0),
  capacity     integer not null check (capacity >= 0),
  position     smallint not null default 0,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint event_ticket_types_name_check check (char_length(btrim(name)) between 1 and 80)
);

create index if not exists event_ticket_types_event_idx on public.event_ticket_types (event_id, position);

drop trigger if exists event_ticket_types_touch_updated_at on public.event_ticket_types;
create trigger event_ticket_types_touch_updated_at
  before update on public.event_ticket_types
  for each row execute function public.touch_updated_at();

-- ── EVT-07 · as entradas ────────────────────────────────────────────────────

create table if not exists public.event_tickets (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete restrict,
  ticket_type_id      uuid not null references public.event_ticket_types (id) on delete restrict,
  -- Nulo só entre a retenção e a criação do caso (o mesmo gesto do pedido).
  case_id             uuid references public.booking_cases (id) on delete set null,
  -- O gesto que as reteve: junta as entradas de um pedido antes de haver caso.
  hold_key            uuid not null,
  -- A pessoa do pedido: 1, 2, 3… Liga-se ao passageiro com a mesma posição.
  position            smallint not null,
  passenger_id        uuid references public.case_passengers (id) on delete set null,
  holder_name         text,
  status              text not null default 'held'
                        check (status in ('held', 'paid', 'issued', 'collected', 'released', 'annulled')),
  -- EVT-11 · o que o QR contém: um código aleatório, nunca dados pessoais.
  code                text not null,
  -- O preço no momento do pedido: mudar o preço do tipo não muda um pedido feito.
  unit_price          bigint not null check (unit_price >= 0),
  currency            char(3) not null,
  held_until          timestamptz,
  paid_at             timestamptz,
  issued_at           timestamptz,
  collected_at        timestamptz,
  collected_by_email  text,
  released_at         timestamptz,
  release_reason      text,
  annulled_at         timestamptz,
  created_at          timestamptz not null default now(),
  constraint event_tickets_code_check check (code ~ '^EVT-[A-Z0-9]{4}-[A-Z0-9]{4}$')
);

create unique index if not exists event_tickets_code_key on public.event_tickets (code);
create index if not exists event_tickets_type_status_idx on public.event_tickets (ticket_type_id, status);
create index if not exists event_tickets_case_idx on public.event_tickets (case_id) where case_id is not null;
create index if not exists event_tickets_hold_key_idx on public.event_tickets (hold_key);
create index if not exists event_tickets_event_idx on public.event_tickets (event_id, status);

-- ── [TOCA NO EXISTENTE] o pedido ganha o evento ─────────────────────────────

alter table public.booking_cases
  add column if not exists event_id uuid references public.events (id) on delete restrict;

create index if not exists booking_cases_event_idx
  on public.booking_cases (event_id) where event_id is not null;

comment on column public.booking_cases.event_id is
  'EVT · o evento deste pedido (pacote voo + entrada). Nula em todos os outros.';

-- ── EVT-07 · a contagem ─────────────────────────────────────────────────────

/*
 * Uma entrada ocupa lugar enquanto está paga, emitida ou levantada, e
 * enquanto está retida dentro do prazo. Uma retenção vencida já não conta.
 */
create or replace function public.event_ticket_counts(p_event uuid)
returns table (ticket_type_id uuid, held integer, issued integer, taken integer)
language sql
stable
security definer
set search_path = public
as $$
  select tt.id,
         count(t.id) filter (where t.status = 'held' and (t.held_until is null or t.held_until > now()))::integer,
         count(t.id) filter (where t.status in ('paid', 'issued', 'collected'))::integer,
         count(t.id) filter (
           where t.status in ('paid', 'issued', 'collected')
              or (t.status = 'held' and (t.held_until is null or t.held_until > now())))::integer
    from public.event_ticket_types tt
    left join public.event_tickets t on t.ticket_type_id = tt.id
   where tt.event_id = p_event
   group by tt.id;
$$;

revoke all on function public.event_ticket_counts(uuid) from public, anon, authenticated;
grant execute on function public.event_ticket_counts(uuid) to service_role;

/*
 * Reter as entradas de um pedido: uma por pessoa, do tipo que cada uma
 * escolheu. Tudo ou nada.
 *
 * As linhas dos tipos são bloqueadas (`for update`, por ordem de id para dois
 * pedidos nunca se bloquearem um ao outro), e só depois se conta. Quem chegar
 * a seguir espera pelo fim desta transação e conta já com estas entradas.
 *
 * Falha com `EVT_UNAVAILABLE` (o evento não aceita pedidos), `EVT_BAD_TYPE`
 * (um tipo que não é deste evento, ou desligado) ou `EVT_SOLD_OUT:<tipo>`.
 */
create or replace function public.event_reserve_tickets(
  p_event      uuid,
  p_types      uuid[],
  p_codes      text[],
  p_hold_key   uuid,
  p_held_until timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event  public.events%rowtype;
  v_type   record;
  v_taken  integer;
  v_wanted integer;
  v_count  integer := coalesce(array_length(p_types, 1), 0);
begin
  if v_count = 0 or v_count <> coalesce(array_length(p_codes, 1), 0) then
    raise exception 'EVT_BAD_TYPE';
  end if;

  select * into v_event from public.events where id = p_event;
  if not found or v_event.status <> 'published' or v_event.ends_on < current_date then
    raise exception 'EVT_UNAVAILABLE';
  end if;

  if (select count(*) from public.event_ticket_types tt
       where tt.event_id = p_event and tt.active and tt.id = any (p_types))
     <> (select count(distinct x) from unnest(p_types) as x) then
    raise exception 'EVT_BAD_TYPE';
  end if;

  for v_type in
    select tt.id, tt.capacity
      from public.event_ticket_types tt
     where tt.event_id = p_event and tt.id = any (p_types)
     order by tt.id
       for update
  loop
    select count(*) into v_taken
      from public.event_tickets t
     where t.ticket_type_id = v_type.id
       and (t.status in ('paid', 'issued', 'collected')
            or (t.status = 'held' and (t.held_until is null or t.held_until > now())));
    select count(*) into v_wanted from unnest(p_types) as x where x = v_type.id;
    if v_taken + v_wanted > v_type.capacity then
      raise exception 'EVT_SOLD_OUT:%', v_type.id;
    end if;
  end loop;

  insert into public.event_tickets
    (event_id, ticket_type_id, hold_key, position, status, code, unit_price, currency, held_until)
  select p_event, x.type_id, p_hold_key, x.ord::smallint, 'held', p_codes[x.ord],
         tt.price, v_event.currency, p_held_until
    from unnest(p_types) with ordinality as x (type_id, ord)
    join public.event_ticket_types tt on tt.id = x.type_id;

  return v_count;
end;
$$;

revoke all on function public.event_reserve_tickets(uuid, uuid[], text[], uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.event_reserve_tickets(uuid, uuid[], text[], uuid, timestamptz) to service_role;

/*
 * Voltar a segurar as entradas de um caso até `p_until` (ao publicar a oferta,
 * ao confirmar o pagamento). As que ainda estão retidas dentro do prazo só
 * são prolongadas. As que venceram ou foram libertadas voltam a ser retidas
 * se ainda houver lugar — outra vez com os tipos bloqueados. Devolve falso, e
 * não muda nada, quando alguma já não cabe (EVT-08).
 */
create or replace function public.event_rehold_case(p_case uuid, p_until timestamptz)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type   record;
  v_taken  integer;
  v_wanted integer;
begin
  for v_type in
    select tt.id, tt.capacity
      from public.event_ticket_types tt
     where tt.id in (select t.ticket_type_id from public.event_tickets t where t.case_id = p_case)
     order by tt.id
       for update
  loop
    -- As que precisam de lugar outra vez: libertadas por prazo, ou vencidas.
    select count(*) into v_wanted
      from public.event_tickets t
     where t.case_id = p_case and t.ticket_type_id = v_type.id
       and ((t.status = 'released' and t.release_reason = 'expired')
            or (t.status = 'held' and t.held_until is not null and t.held_until <= now()));
    if v_wanted > 0 then
      select count(*) into v_taken
        from public.event_tickets t
       where t.ticket_type_id = v_type.id
         and (t.status in ('paid', 'issued', 'collected')
              or (t.status = 'held' and (t.held_until is null or t.held_until > now())));
      if v_taken + v_wanted > v_type.capacity then
        return false;
      end if;
    end if;
  end loop;

  update public.event_tickets t
     set status = 'held',
         released_at = null,
         release_reason = null,
         held_until = greatest(coalesce(t.held_until, p_until), p_until)
   where t.case_id = p_case
     and (t.status = 'held' or (t.status = 'released' and t.release_reason = 'expired'));

  return true;
end;
$$;

revoke all on function public.event_rehold_case(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.event_rehold_case(uuid, timestamptz) to service_role;

/* O processo de 5 em 5 minutos: as retenções vencidas passam a Libertada. */
create or replace function public.event_release_expired()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.event_tickets
     set status = 'released', released_at = now(), release_reason = 'expired'
   where status = 'held'
     and held_until is not null
     and held_until <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.event_release_expired() from public, anon, authenticated;
grant execute on function public.event_release_expired() to service_role;

-- ── os estados seguem o caso ────────────────────────────────────────────────

create or replace function public.event_tickets_follow_case()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.event_id is null or new.stage is not distinct from old.stage then
    return new;
  end if;

  /* Um caso reaberto depois de cancelado: as entradas ficam por reter outra
     vez, e é a publicação da oferta que o tenta (`event_rehold_case`). */
  if old.stage = 'cancelado' then
    update public.event_tickets
       set release_reason = 'expired'
     where case_id = new.id and status = 'released' and release_reason = 'cancelled';
  end if;

  if new.stage = 'pago' then
    /* Pago dentro do prazo: Paga. Uma retenção que já tinha vencido só volta
       se ainda houver lugar; se não houver, fica Libertada e a ficha do caso
       avisa (o reembolso trata-se fora). */
    if not public.event_rehold_case(new.id, now() + interval '30 days') then
      update public.event_tickets
         set status = 'released', released_at = now(), release_reason = 'expired'
       where case_id = new.id and status = 'held'
         and held_until is not null and held_until <= now();
    end if;
    update public.event_tickets
       set status = 'paid', paid_at = now(), held_until = null
     where case_id = new.id and status = 'held';

  elsif new.stage = 'emitido' then
    /* EVT-10 · primeiro o voo, depois a entrada. O nome é o do passageiro
       com a mesma posição do pedido. */
    update public.event_tickets t
       set status = 'issued',
           issued_at = now(),
           held_until = null,
           paid_at = coalesce(t.paid_at, now()),
           passenger_id = p.id,
           holder_name = nullif(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '')
      from (
        select t2.id as ticket_id, cp.id, cp.first_name, cp.last_name
          from (select id, row_number() over (order by position, created_at) as rn
                  from public.event_tickets
                 where case_id = new.id and status in ('held', 'paid')) t2
          left join (select id, first_name, last_name,
                            row_number() over (order by position) as rn
                       from public.case_passengers
                      where case_id = new.id) cp on cp.rn = t2.rn
      ) p
     where t.id = p.ticket_id;

  elsif new.stage = 'cancelado' then
    update public.event_tickets
       set status = 'annulled', annulled_at = now()
     where case_id = new.id and status in ('issued', 'collected');
    update public.event_tickets
       set status = 'released', released_at = now(), release_reason = 'cancelled', held_until = null
     where case_id = new.id and status in ('held', 'paid');
  end if;

  return new;
end;
$$;

drop trigger if exists booking_cases_event_tickets on public.booking_cases;
create trigger booking_cases_event_tickets
  after update of stage on public.booking_cases
  for each row execute function public.event_tickets_follow_case();

/*
 * EVT-07 · "quando a oferta é publicada, a retenção estende-se até ao prazo
 * de pagamento". O prazo vive no pagamento (`expires_at`, e o da verificação
 * do comprovativo): sempre que ele muda, as entradas ainda retidas do caso
 * acompanham-no. Nunca encurta.
 */
create or replace function public.event_tickets_follow_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_until timestamptz := greatest(new.expires_at, new.review_deadline_at);
begin
  if v_until is null then
    return new;
  end if;
  update public.event_tickets
     set held_until = greatest(held_until, v_until)
   where case_id = new.case_id
     and status = 'held'
     and held_until is not null
     and held_until > now();
  return new;
end;
$$;

drop trigger if exists case_payments_event_tickets on public.case_payments;
create trigger case_payments_event_tickets
  after insert or update of expires_at, review_deadline_at on public.case_payments
  for each row execute function public.event_tickets_follow_payment();

-- ── RLS ─────────────────────────────────────────────────────────────────────
--
-- O back-office lê os eventos da sua empresa. Escrever é só pelo servidor
-- (service role), depois de o código verificar quem pede. O link público lê
-- pela service role, no servidor: não há política para `anon`.

alter table public.events enable row level security;
alter table public.event_ticket_types enable row level security;
alter table public.event_tickets enable row level security;

drop policy if exists events_select on public.events;
create policy events_select on public.events
  for select to authenticated
  using (public.can_see_partner(partner_id) and public.is_bo_allowed());

drop policy if exists event_ticket_types_select on public.event_ticket_types;
create policy event_ticket_types_select on public.event_ticket_types
  for select to authenticated
  using (exists (
    select 1 from public.events e
     where e.id = event_id and public.can_see_partner(e.partner_id) and public.is_bo_allowed()));

drop policy if exists event_tickets_select on public.event_tickets;
create policy event_tickets_select on public.event_tickets
  for select to authenticated
  using (exists (
    select 1 from public.events e
     where e.id = event_id and public.can_see_partner(e.partner_id) and public.is_bo_allowed()));

revoke insert, update, delete on public.events from anon, authenticated;
revoke insert, update, delete on public.event_ticket_types from anon, authenticated;
revoke insert, update, delete on public.event_tickets from anon, authenticated;

commit;

notify pgrst, 'reload schema';
