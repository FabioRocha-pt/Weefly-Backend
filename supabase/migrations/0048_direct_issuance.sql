-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · EMD-01..EMD-09 — Emissão direta
-- ═══════════════════════════════════════════════════════════════════════════
--
-- "Uma forma de a WeeFly Global (por agora, só o Dominik) registar e enviar um
-- bilhete sem passar pelo fluxo do Concierge."
--
-- O que esta migração faz:
--
--   1. `bo_allowlist.direct_issue`: a permissão "Emissão direta", por pessoa
--      (EMD-01). Nasce desligada para todos e ligada só ao Dominik.
--   2. `direct_issues`: a emissão direta, do rascunho ao registo (EMD-02,
--      EMD-04, EMD-06, EMD-07). Guarda os valores (custo, preço, taxa, margem)
--      e o pagamento. Um rascunho não tem pedido nem conta nas contas.
--   3. `direct_issue_tickets`: os números de bilhete das emissões ativas, com
--      índice único. O mesmo número não entra em duas emissões (EMD-02).
--   4. `direct_issue_log`: quem, quando, antes e depois (EMD-08).
--   5. `direct_issue_emit`, `direct_issue_void`, `direct_issue_mark_paid`:
--      cada gesto numa transação só. Emitir cria o pedido nas tabelas de sempre
--      (lead, trip_request com a referência WF normal, booking_case já em
--      `emitido`, proposta, voos, passageiros, pagamento), para o PDF, o email,
--      a página do pedido, as Minhas passagens e os relatórios funcionarem sem
--      mudar nada do que existe.
--
-- O único toque numa tabela existente é a coluna nova em `bo_allowlist`
-- (falsa por defeito). Nenhuma linha existente muda, tirando a do Dominik.
--
-- Depende da 0045. Idempotente.
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0048_direct_issuance.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

-- ── 1. A permissão ──────────────────────────────────────────────────────────

alter table public.bo_allowlist
  add column if not exists direct_issue boolean not null default false;

comment on column public.bo_allowlist.direct_issue is
  'EMD-01 · a permissão "Emissão direta". Só vale em contas da empresa operadora (WeeFly Global); o Admin liga e desliga por pessoa.';

-- "Por defeito só o Dominik."
update public.bo_allowlist a
   set direct_issue = true
  from public.partners p
 where p.id = a.partner_id
   and p.is_operator
   and a.label = 'Dominik'
   and a.direct_issue = false;

-- ── 2. A emissão ────────────────────────────────────────────────────────────

create table if not exists public.direct_issues (
  id                    uuid primary key default gen_random_uuid(),
  partner_id            uuid not null references public.partners (id),
  status                text not null default 'draft',
  -- O formulário inteiro, tal como foi escrito. É o rascunho e, depois de
  -- emitir, a fotografia do que se emitiu (EMD-06: não se edita).
  payload               jsonb not null default '{}'::jsonb,
  client_name           text,
  client_email          text,
  client_phone          text,
  contact_origin        text,
  vip_client_id         uuid references public.vip_clients (id) on delete set null,
  lead_id               uuid references public.leads (id) on delete set null,
  case_id               uuid references public.booking_cases (id) on delete set null,
  reference             text,
  pnr                   text,
  currency              char(3),
  -- Em unidades menores (cêntimos), como todos os valores do sistema.
  cost                  bigint,
  price                 bigint,
  service_fee           bigint not null default 0,
  margin                bigint generated always as (price + service_fee - cost) stored,
  payment_status        text,
  payment_method        text,
  payment_date          date,
  payment_reference     text,
  payment_proof_path    text,
  payment_proof_name    text,
  expected_date         date,
  paid_marked_at        timestamptz,
  paid_marked_by_email  text,
  created_by            uuid,
  created_by_email      text not null,
  issued_at             timestamptz,
  issued_by             uuid,
  issued_by_email       text,
  issued_by_label       text,
  voided_at             timestamptz,
  voided_by_email       text,
  void_reason           text,
  -- A emissão nova que corrige uma anulada aponta para ela (EMD-06).
  replaces_id           uuid references public.direct_issues (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint direct_issues_status_check check (status in ('draft', 'issued', 'voided')),
  constraint direct_issues_contact_origin_check check (
    contact_origin is null or contact_origin in ('whatsapp', 'telefone', 'presencial', 'email')
  ),
  constraint direct_issues_payment_status_check check (
    payment_status is null or payment_status in ('paid', 'receivable')
  ),
  constraint direct_issues_payment_method_check check (
    payment_method is null or payment_method in ('vinti4', 'transfer', 'cash', 'other')
  ),
  constraint direct_issues_amounts_check check (
    (cost is null or cost >= 0) and (price is null or price >= 0) and service_fee >= 0
  ),
  -- Emitida (ou anulada depois de emitida): tem pedido, PNR e os valores.
  constraint direct_issues_issued_complete check (
    status = 'draft'
    or (
      reference is not null and pnr is not null and currency is not null
      and cost is not null and price is not null
      and payment_status is not null
      and issued_at is not null and issued_by_email is not null
    )
  ),
  constraint direct_issues_void_reason check (
    status <> 'voided'
    or (voided_at is not null and voided_by_email is not null
        and char_length(btrim(coalesce(void_reason, ''))) >= 3)
  )
);

create index if not exists direct_issues_partner_idx
  on public.direct_issues (partner_id, status, created_at desc);
create unique index if not exists direct_issues_case_key
  on public.direct_issues (case_id) where case_id is not null;
create index if not exists direct_issues_receivable_idx
  on public.direct_issues (partner_id, expected_date)
  where status = 'issued' and payment_status = 'receivable';

comment on table public.direct_issues is
  'EMD · emissão direta: um bilhete registado pela WeeFly Global sem passar pelo Concierge. Rascunho, emitida ou anulada; só a emitida conta nas contas.';

drop trigger if exists direct_issues_touch on public.direct_issues;
create trigger direct_issues_touch
  before update on public.direct_issues
  for each row execute function public.touch_updated_at();

-- ── 3. Os números de bilhete ────────────────────────────────────────────────

create table if not exists public.direct_issue_tickets (
  id              uuid primary key default gen_random_uuid(),
  issue_id        uuid not null references public.direct_issues (id) on delete cascade,
  ticket_number   text not null,
  passenger_name  text,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  constraint direct_issue_tickets_number_check check (ticket_number ~ '^[0-9]{13}$')
);

-- "Número de bilhete repetido (já usado noutra emissão) é recusado." Uma
-- emissão anulada liberta os seus (active = false), para a correção os usar.
create unique index if not exists direct_issue_tickets_active_key
  on public.direct_issue_tickets (ticket_number) where active;
create index if not exists direct_issue_tickets_issue_idx
  on public.direct_issue_tickets (issue_id);

-- ── 4. A auditoria ──────────────────────────────────────────────────────────

create table if not exists public.direct_issue_log (
  id             uuid primary key default gen_random_uuid(),
  issue_id       uuid not null references public.direct_issues (id) on delete cascade,
  action         text not null,
  actor_user_id  uuid,
  actor_email    text not null,
  before         jsonb,
  after          jsonb,
  detail         text,
  created_at     timestamptz not null default now(),
  constraint direct_issue_log_action_check check (
    action in (
      'draft_created', 'draft_saved', 'issued',
      'sent_email', 'downloaded', 'link_copied',
      'voided', 'payment_marked'
    )
  )
);

create index if not exists direct_issue_log_issue_idx
  on public.direct_issue_log (issue_id, created_at);

comment on table public.direct_issue_log is
  'EMD-08 · cada ação numa emissão direta (rascunho, emissão, envio, anulação, pagamento): quem, quando, valores antes e depois.';

-- ── RLS ─────────────────────────────────────────────────────────────────────
-- Os relatórios e a lista de pedidos leem `direct_issues` pela sessão: vê-a
-- quem vê a empresa. Escrever é só pelas server actions (service role), depois
-- de confirmarem a permissão. Os bilhetes e a auditoria não têm política:
-- só o service role lhes chega.

alter table public.direct_issues enable row level security;
alter table public.direct_issue_tickets enable row level security;
alter table public.direct_issue_log enable row level security;

drop policy if exists direct_issues_select on public.direct_issues;
create policy direct_issues_select on public.direct_issues
  for select to authenticated
  using (public.can_see_partner(partner_id) and public.is_bo_allowed());

-- ── 5. Emitir, anular, marcar como pago ─────────────────────────────────────

-- Os valores do registo, para o "antes e depois" da auditoria.
create or replace function public.direct_issue_snapshot(i public.direct_issues)
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'status', i.status,
    'reference', i.reference,
    'pnr', i.pnr,
    'currency', i.currency,
    'cost', i.cost,
    'price', i.price,
    'service_fee', i.service_fee,
    'margin', i.margin,
    'payment_status', i.payment_status,
    'payment_method', i.payment_method,
    'payment_date', i.payment_date,
    'payment_reference', i.payment_reference,
    'payment_proof', i.payment_proof_name,
    'expected_date', i.expected_date,
    'void_reason', i.void_reason
  );
$$;

-- O pagamento do pedido, como os outros pagamentos confirmados à mão.
create or replace function public.direct_issue_payment_row(
  i public.direct_issues,
  p_actor uuid
) returns void
language plpgsql
as $$
declare
  v_total bigint := coalesce(i.price, 0) + coalesce(i.service_fee, 0);
begin
  -- `case_payments.amount` tem de ser positivo: um bilhete oferecido não tem
  -- pagamento nenhum para registar.
  if i.case_id is null or v_total <= 0 then
    return;
  end if;
  insert into public.case_payments (
    case_id, amount, currency, description, status, method, paid_at,
    marked_manually_by, admin_confirmed, admin_confirmed_at, admin_confirmed_by,
    received_amount, bank_reference, value_date, proof_status
  ) values (
    i.case_id, v_total, i.currency, 'Emissão direta', 'COMPLETED', i.payment_method,
    coalesce(i.payment_date::timestamptz, now()),
    p_actor, true, now(), p_actor,
    v_total, i.payment_reference, i.payment_date,
    case when i.payment_proof_path is not null then 'validado' else 'nenhum' end
  );
end;
$$;

create or replace function public.direct_issue_emit(
  p_issue        uuid,
  p_token        text,
  p_actor        uuid,
  p_actor_email  text,
  p_actor_label  text
) returns table (case_id uuid, reference text, token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  i         public.direct_issues%rowtype;
  d         jsonb;
  c         jsonb;
  pay       jsonb;
  s         jsonb;
  p         jsonb;
  bag       jsonb;
  v_first   jsonb;
  v_last    jsonb;
  v_back    jsonb;
  v_email   text;
  v_lead    uuid;
  v_vip     uuid;
  v_trip    uuid;
  v_ref     text;
  v_case    uuid;
  v_prop    uuid;
  v_offer   uuid;
  v_seg     uuid;
  v_pnr     text;
  v_cur     text;
  v_n       integer;
  v_ord     bigint;
  v_tickets text[];
  v_adults  integer;
  v_children integer;
  v_infants integer;
  v_now     timestamptz := now();
begin
  select * into i from public.direct_issues di where di.id = p_issue for update;
  if not found then
    raise exception 'direct_issue_not_found';
  end if;
  if i.status <> 'draft' then
    raise exception 'direct_issue_not_draft';
  end if;

  d := i.payload;
  c := coalesce(d -> 'client', '{}'::jsonb);
  pay := coalesce(d -> 'payment', '{}'::jsonb);
  v_pnr := upper(btrim(coalesce(d ->> 'pnr', '')));
  v_cur := upper(btrim(coalesce(d ->> 'currency', '')));
  v_email := lower(btrim(coalesce(c ->> 'email', '')));

  -- A aceitação (EMD-02). A server action já o disse ao utilizador com
  -- palavras; isto é a rede por baixo.
  if v_pnr !~ '^[A-Z0-9]{6}$' then raise exception 'direct_issue_pnr'; end if;
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'direct_issue_currency'; end if;
  if btrim(coalesce(c ->> 'name', '')) = '' or v_email = '' then
    raise exception 'direct_issue_client';
  end if;
  if jsonb_typeof(d -> 'segments') <> 'array' or jsonb_array_length(d -> 'segments') = 0 then
    raise exception 'direct_issue_segments';
  end if;
  if jsonb_typeof(d -> 'passengers') <> 'array' or jsonb_array_length(d -> 'passengers') = 0 then
    raise exception 'direct_issue_passengers';
  end if;
  if (d ->> 'cost') is null or (d ->> 'price') is null then
    raise exception 'direct_issue_amounts';
  end if;
  if coalesce(pay ->> 'status', '') not in ('paid', 'receivable') then
    raise exception 'direct_issue_payment';
  end if;

  select array_agg(x ->> 'ticketNumber') into v_tickets
    from jsonb_array_elements(d -> 'passengers') x;
  if exists (select 1 from unnest(v_tickets) t where t is null or t !~ '^[0-9]{13}$') then
    raise exception 'direct_issue_ticket_format';
  end if;
  if (select count(distinct t) from unnest(v_tickets) t) <> array_length(v_tickets, 1) then
    raise exception 'direct_issue_ticket_duplicate';
  end if;
  -- Já usado noutra emissão: direta (índice único, mais abaixo) ou normal.
  if exists (
    select 1 from public.direct_issue_tickets t
     where t.active and t.ticket_number = any (v_tickets)
  ) or exists (
    select 1 from public.case_passengers cp
     where regexp_replace(coalesce(cp.ticket_number, ''), '[^0-9]', '', 'g') = any (v_tickets)
  ) then
    raise exception 'direct_issue_ticket_used';
  end if;

  -- ── o cliente ──
  if nullif(c ->> 'vipClientId', '') is not null then
    select v.id into v_vip from public.vip_clients v
     where v.id = (c ->> 'vipClientId')::uuid and v.partner_id = i.partner_id;
    if v_vip is null then raise exception 'direct_issue_vip'; end if;
  end if;

  if nullif(c ->> 'leadId', '') is not null then
    select l.id into v_lead from public.leads l
     where l.id = (c ->> 'leadId')::uuid and l.partner_id = i.partner_id;
  end if;
  if v_lead is null then
    select l.id into v_lead from public.leads l
     where l.partner_id = i.partner_id and lower(l.email) = v_email
     order by l.created_at limit 1;
  end if;
  if v_lead is null then
    insert into public.leads (
      full_name, email, phone_prefix, phone, phone_e164, phone_country,
      locale, source_channel, consent, partner_id
    ) values (
      btrim(c ->> 'name'), v_email,
      nullif(c ->> 'dialCode', ''), nullif(c ->> 'phone', ''),
      nullif(c ->> 'phoneE164', ''), nullif(upper(c ->> 'country'), ''),
      coalesce(nullif(c ->> 'locale', ''), 'pt'), 'manual', false, i.partner_id
    ) returning id into v_lead;
  end if;

  -- ── o pedido, com a referência normal ──
  select x into v_first from jsonb_array_elements(d -> 'segments') with ordinality as e(x, ord)
   where x ->> 'direction' = 'ida' order by ord limit 1;
  select x into v_last from jsonb_array_elements(d -> 'segments') with ordinality as e(x, ord)
   where x ->> 'direction' = 'ida' order by ord desc limit 1;
  select x into v_back from jsonb_array_elements(d -> 'segments') with ordinality as e(x, ord)
   where x ->> 'direction' = 'volta' order by ord limit 1;
  if v_first is null then raise exception 'direct_issue_segments'; end if;

  select count(*) filter (where x ->> 'type' = 'adult'),
         count(*) filter (where x ->> 'type' = 'child'),
         count(*) filter (where x ->> 'type' = 'infant')
    into v_adults, v_children, v_infants
    from jsonb_array_elements(d -> 'passengers') x;

  insert into public.trip_requests (
    lead_id, status, trip_type, origin, destination, depart_date, return_date,
    adults, children, infants, infants_on_lap, cabin_class, currency, intake, partner_id
  ) values (
    v_lead, 'fechado',
    case when v_back is null then 'one_way' else 'round_trip' end,
    upper(v_first ->> 'origin'), upper(v_last ->> 'destination'),
    left(v_first ->> 'departAt', 10)::date,
    case when v_back is null then null else left(v_back ->> 'departAt', 10)::date end,
    v_adults, v_children, v_infants, v_infants,
    coalesce(nullif(v_first ->> 'cabin', ''), 'economy'), v_cur, 'direta', i.partner_id
  ) returning id, trip_requests.reference into v_trip, v_ref;

  -- ── o caso: já emitido e arquivado (não há nada para tratar) ──
  insert into public.booking_cases (
    token, stage, trip_request_id, lead_id, created_by, pnr,
    issued_at, issued_by, issuing_carrier, cost_real,
    seller_email, seller_label, seller_set_at, seller_set_by,
    claimed_at, claimed_by_email,
    closed_at, closed_by, closed_by_email, closed_reason,
    partner_id, vip_client_id, channel
  ) values (
    p_token, 'emitido', v_trip, v_lead, p_actor, v_pnr,
    v_now, p_actor, upper(nullif(v_first ->> 'carrier', '')), (d ->> 'cost')::bigint,
    p_actor_email, p_actor_label, v_now, p_actor,
    v_now, p_actor_email,
    v_now, p_actor, p_actor_email, 'emitido',
    i.partner_id, v_vip, case when v_vip is null then 'publico' else 'vip' end
  ) returning id into v_case;

  update public.case_links cl
     set status = 'submetido', submitted_at = v_now, unlocked_at = coalesce(cl.unlocked_at, v_now)
   where cl.case_id = v_case;

  -- ── a proposta com uma oferta só, a escolhida ──
  insert into public.case_proposals (case_id, status, currency, published_at, published_by, selected_at)
  values (v_case, 'publicada', v_cur, v_now, p_actor, v_now)
  returning id into v_prop;

  bag := coalesce(v_first -> 'baggage', '{}'::jsonb);
  insert into public.case_offers (
    proposal_id, position, name, fare_name,
    price_adult, price_child, price_infant, taxes_total, service_fee, cost_total,
    baggage_cabin_count, baggage_hold_count
  ) values (
    v_prop, 0, 'Emissão direta', nullif(d ->> 'fareName', ''),
    0, 0, 0, (d ->> 'price')::bigint, coalesce((d ->> 'fee')::bigint, 0), (d ->> 'cost')::bigint,
    least(9, greatest(0, coalesce((bag ->> 'cabinPieces')::int, 1))),
    least(9, greatest(0, coalesce((bag ->> 'checkedPieces')::int, 0)))
  ) returning id into v_offer;

  update public.case_proposals set selected_offer_id = v_offer where id = v_prop;

  -- ── os voos e a bagagem de cada um ──
  v_n := 0;
  for s, v_ord in
    select x, ord from jsonb_array_elements(d -> 'segments') with ordinality as e(x, ord) order by ord
  loop
    v_n := v_n + 1;
    insert into public.case_offer_segments (
      offer_id, direction, position, carrier_code, flight_number, booking_class, cabin,
      origin, destination, depart_at, arrive_at
    ) values (
      v_offer, s ->> 'direction', v_n,
      upper(nullif(s ->> 'carrier', '')), nullif(s ->> 'flightNumber', ''),
      upper(nullif(s ->> 'bookingClass', '')),
      coalesce(nullif(s ->> 'cabin', ''), 'economy'),
      upper(s ->> 'origin'), upper(s ->> 'destination'),
      (s ->> 'departAt')::timestamp, (s ->> 'arriveAt')::timestamp
    ) returning id into v_seg;

    bag := coalesce(s -> 'baggage', '{}'::jsonb);
    insert into public.case_offer_segment_baggage (
      segment_id, personal_item, cabin_pieces, cabin_kg, checked_pieces, checked_kg
    ) values (
      v_seg,
      coalesce((bag ->> 'personal')::boolean, true),
      least(9, greatest(0, coalesce((bag ->> 'cabinPieces')::int, 1))),
      nullif(bag ->> 'cabinKg', '')::numeric,
      least(9, greatest(0, coalesce((bag ->> 'checkedPieces')::int, 0))),
      nullif(bag ->> 'checkedKg', '')::numeric
    );
  end loop;

  -- ── os passageiros, cada um com o seu bilhete ──
  v_n := 0;
  for p, v_ord in
    select x, ord from jsonb_array_elements(d -> 'passengers') with ordinality as e(x, ord) order by ord
  loop
    v_n := v_n + 1;
    insert into public.case_passengers (
      case_id, position, passenger_type, first_name, last_name, birth_date, ticket_number
    ) values (
      v_case, v_n, p ->> 'type', btrim(p ->> 'firstName'), btrim(p ->> 'lastName'),
      nullif(p ->> 'birthDate', '')::date, p ->> 'ticketNumber'
    );
    insert into public.direct_issue_tickets (issue_id, ticket_number, passenger_name)
    values (i.id, p ->> 'ticketNumber', btrim(p ->> 'lastName') || '/' || btrim(p ->> 'firstName'));
  end loop;

  -- ── o registo ──
  update public.direct_issues di set
    status = 'issued',
    case_id = v_case,
    lead_id = v_lead,
    vip_client_id = v_vip,
    reference = v_ref,
    pnr = v_pnr,
    currency = v_cur,
    cost = (d ->> 'cost')::bigint,
    price = (d ->> 'price')::bigint,
    service_fee = coalesce((d ->> 'fee')::bigint, 0),
    client_name = btrim(c ->> 'name'),
    client_email = v_email,
    client_phone = nullif(btrim(coalesce(c ->> 'dialCode', '') || ' ' || coalesce(c ->> 'phone', '')), ''),
    contact_origin = nullif(c ->> 'contactOrigin', ''),
    payment_status = pay ->> 'status',
    payment_method = case when pay ->> 'status' = 'paid' then nullif(pay ->> 'method', '') end,
    payment_date = case when pay ->> 'status' = 'paid' then nullif(pay ->> 'date', '')::date end,
    payment_reference = case when pay ->> 'status' = 'paid' then nullif(pay ->> 'reference', '') end,
    payment_proof_path = case when pay ->> 'status' = 'paid' then nullif(pay ->> 'proofPath', '') end,
    payment_proof_name = case when pay ->> 'status' = 'paid' then nullif(pay ->> 'proofName', '') end,
    expected_date = case when pay ->> 'status' = 'receivable' then nullif(pay ->> 'expectedDate', '')::date end,
    paid_marked_at = case when pay ->> 'status' = 'paid' then v_now end,
    paid_marked_by_email = case when pay ->> 'status' = 'paid' then p_actor_email end,
    issued_at = v_now,
    issued_by = p_actor,
    issued_by_email = p_actor_email,
    issued_by_label = p_actor_label
  where di.id = i.id
  returning * into i;

  -- Pago: o pagamento entra já. A receber: entra quando for marcado como pago
  -- (um pagamento pendente seria apanhado pelos prazos do Concierge).
  if i.payment_status = 'paid' then
    perform public.direct_issue_payment_row(i, p_actor);
  end if;

  insert into public.case_events (case_id, kind, title, detail, actor_id, actor_email, actor_kind, payload)
  values (
    v_case, 'tickets_issued',
    'Emissão direta registada por ' || coalesce(nullif(p_actor_label, ''), p_actor_email),
    'PNR ' || v_pnr || ' · ' || array_length(v_tickets, 1) || ' bilhete(s)',
    p_actor, p_actor_email, 'staff',
    jsonb_build_object('direct', true, 'directIssueId', i.id, 'pnr', v_pnr, 'tickets', to_jsonb(v_tickets))
  );

  insert into public.direct_issue_log (issue_id, action, actor_user_id, actor_email, before, after, detail)
  values (i.id, 'issued', p_actor, p_actor_email, null, public.direct_issue_snapshot(i), v_ref);

  return query select v_case, v_ref, p_token;
end;
$$;

-- Anular: a emissão sai das contas, os bilhetes ficam livres para a correção,
-- e o pedido deixa de mostrar um bilhete que já não vale.
create or replace function public.direct_issue_void(
  p_issue        uuid,
  p_reason       text,
  p_actor        uuid,
  p_actor_email  text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  i       public.direct_issues%rowtype;
  v_before jsonb;
begin
  select * into i from public.direct_issues di where di.id = p_issue for update;
  if not found then raise exception 'direct_issue_not_found'; end if;
  if i.status <> 'issued' then raise exception 'direct_issue_not_issued'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'direct_issue_void_reason'; end if;

  v_before := public.direct_issue_snapshot(i);

  update public.direct_issues di set
    status = 'voided', voided_at = now(), voided_by_email = p_actor_email, void_reason = btrim(p_reason)
  where di.id = i.id
  returning * into i;

  update public.direct_issue_tickets t set active = false where t.issue_id = i.id;

  if i.case_id is not null then
    update public.case_passengers cp set ticket_number = null where cp.case_id = i.case_id;
    update public.booking_cases bc set
      stage = 'cancelado', pnr = null, issued_at = null, closed_reason = 'outro',
      closed_note = 'Emissão direta anulada: ' || btrim(p_reason)
    where bc.id = i.case_id;
    insert into public.case_events (case_id, kind, title, detail, actor_id, actor_email, actor_kind, payload)
    values (
      i.case_id, 'direct_issue_voided', 'Emissão direta anulada', btrim(p_reason),
      p_actor, p_actor_email, 'staff', jsonb_build_object('directIssueId', i.id, 'pnr', i.pnr)
    );
  end if;

  insert into public.direct_issue_log (issue_id, action, actor_user_id, actor_email, before, after, detail)
  values (i.id, 'voided', p_actor, p_actor_email, v_before, public.direct_issue_snapshot(i), btrim(p_reason));
end;
$$;

-- "Marcar como pago" (EMD-07): a única coisa que muda depois de emitir.
create or replace function public.direct_issue_mark_paid(
  p_issue        uuid,
  p_method       text,
  p_date         date,
  p_reference    text,
  p_proof_path   text,
  p_proof_name   text,
  p_actor        uuid,
  p_actor_email  text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  i       public.direct_issues%rowtype;
  v_before jsonb;
begin
  select * into i from public.direct_issues di where di.id = p_issue for update;
  if not found then raise exception 'direct_issue_not_found'; end if;
  if i.status <> 'issued' or i.payment_status <> 'receivable' then
    raise exception 'direct_issue_not_receivable';
  end if;
  if p_method is null or p_date is null then raise exception 'direct_issue_payment'; end if;

  v_before := public.direct_issue_snapshot(i);

  update public.direct_issues di set
    payment_status = 'paid',
    payment_method = p_method,
    payment_date = p_date,
    payment_reference = nullif(btrim(coalesce(p_reference, '')), ''),
    payment_proof_path = nullif(p_proof_path, ''),
    payment_proof_name = nullif(p_proof_name, ''),
    paid_marked_at = now(),
    paid_marked_by_email = p_actor_email
  where di.id = i.id
  returning * into i;

  perform public.direct_issue_payment_row(i, p_actor);

  if i.case_id is not null then
    insert into public.case_events (case_id, kind, title, detail, actor_id, actor_email, actor_kind, payload)
    values (
      i.case_id, 'direct_issue_paid', 'Emissão direta marcada como paga',
      p_method || ' · ' || p_date::text, p_actor, p_actor_email, 'staff',
      jsonb_build_object('directIssueId', i.id)
    );
  end if;

  insert into public.direct_issue_log (issue_id, action, actor_user_id, actor_email, before, after, detail)
  values (i.id, 'payment_marked', p_actor, p_actor_email, v_before, public.direct_issue_snapshot(i), null);
end;
$$;

-- As três funções só se chamam do servidor, depois de confirmada a permissão.
revoke all on function public.direct_issue_emit(uuid, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.direct_issue_void(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.direct_issue_mark_paid(uuid, text, date, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.direct_issue_payment_row(public.direct_issues, uuid) from public, anon, authenticated;
grant execute on function public.direct_issue_emit(uuid, text, uuid, text, text) to service_role;
grant execute on function public.direct_issue_void(uuid, text, uuid, text) to service_role;
grant execute on function public.direct_issue_mark_paid(uuid, text, date, text, text, text, uuid, text) to service_role;
grant execute on function public.direct_issue_payment_row(public.direct_issues, uuid) to service_role;

commit;
