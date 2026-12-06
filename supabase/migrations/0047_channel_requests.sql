-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · P-05 (CTY-04) — pedir o canal Ministérios
-- ═══════════════════════════════════════════════════════════════════════════
--
-- "Uma empresa sem o canal Ministérios vê Pedir acesso a Ministérios. O pedido
-- vai ao master, no Admin. O master aprova ou recusa, com motivo. Ao aprovar,
-- o menu Ministérios aparece. A empresa recebe aviso da decisão."
--
-- `channel_requests` guarda o pedido, como a `organisation_requests` (0034)
-- guarda o de um ministério: pendente, aprovado ou recusado, com motivo e quem
-- decidiu. Aprovar é acrescentar `B2G` a `partners.channels`: feito pela server
-- action (service role), depois de confirmar que a sessão é da WeeFly.
--
-- Só cria uma tabela nova e alarga a lista de acções do registo de acessos.
-- Depende da 0032 e da 0034. Idempotente.
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0047_channel_requests.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

create table if not exists public.channel_requests (
  id                  uuid primary key default gen_random_uuid(),
  partner_id          uuid not null references public.partners (id) on delete cascade,
  channel             text not null default 'B2G',
  status              text not null default 'pending',
  note                text,
  reason              text,
  requested_by_email  text not null,
  decided_by_email    text,
  decided_at          timestamptz,
  created_at          timestamptz not null default now(),
  constraint channel_requests_channel_check check (channel in ('B2G')),
  constraint channel_requests_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint channel_requests_decision_check check (
    (status = 'pending' and decided_at is null and decided_by_email is null)
    or (status <> 'pending' and decided_at is not null and decided_by_email is not null)
  ),
  constraint channel_requests_reject_reason check (
    status <> 'rejected' or char_length(btrim(coalesce(reason, ''))) >= 3
  )
);

create index if not exists channel_requests_partner_idx
  on public.channel_requests (partner_id, created_at desc);
-- O mesmo canal não fica pendente duas vezes na mesma empresa.
create unique index if not exists channel_requests_one_pending
  on public.channel_requests (partner_id, channel) where status = 'pending';

comment on table public.channel_requests is
  'CTY-04 · um canal (Ministérios) pedido por uma empresa ao master. Só a WeeFly aprova (liga o canal) ou recusa, com motivo.';

alter table public.channel_requests enable row level security;

drop policy if exists channel_requests_select on public.channel_requests;
create policy channel_requests_select on public.channel_requests
  for select to authenticated
  using (public.can_see_partner(partner_id) and public.is_bo_allowed());

-- Sem políticas de escrita: pede-se e decide-se pela service role, depois de
-- a server action verificar a sessão.
revoke insert, update, delete on public.channel_requests from anon, authenticated;

-- ── O registo de acessos: as três acções novas ──────────────────────────────

alter table public.access_audit drop constraint if exists access_audit_action_check;
alter table public.access_audit add constraint access_audit_action_check check (action in (
  'user_created', 'user_updated', 'user_suspended', 'user_reactivated',
  'partner_created', 'partner_updated', 'partner_suspended', 'partner_reactivated',
  'organisation_created', 'organisation_updated', 'organisation_link_rotated',
  'budget_adjusted', 'admin_intervention',
  'vip_created', 'vip_updated', 'vip_deactivated', 'vip_reactivated',
  'secretary_created', 'secretary_updated', 'secretary_pin_generated',
  'secretary_pin_locked', 'secretary_deactivated', 'secretary_reactivated',
  'ministry_requested', 'ministry_request_approved', 'ministry_request_rejected',
  'case_claimed', 'case_released', 'urgency_changed', 'proposal_review_requested',
  -- CTY-04 · pedir o canal Ministérios
  'channel_requested', 'channel_request_approved', 'channel_request_rejected'));

commit;

notify pgrst, 'reload schema';
