-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · Eventos · cartaz, galeria e programação (proposta de 9 de dezembro)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- A página pública do evento passa a ter a capa em ecrã inteiro, um cartaz que
-- se abre à parte, uma galeria de fotografias com título e legenda, e um texto
-- de programação. Nada do que existe muda de significado:
--
--   · `events.cover_wide`  · a mesma capa, mais larga (até 1920 px), para o
--     ecrã inteiro. `cover_large` (1200 × 630) continua a ser a da partilha.
--   · `events.poster_url`  · o cartaz, independente da capa.
--   · `events.programme`   · a programação, em texto.
--   · `event_photos`       · a galeria: ordem, título e legenda por fotografia.
--
-- As imagens ficam no bucket `brand`, ao lado das capas (`events/<id>/…`).
-- Escrever é só pelo servidor (service role), como nas outras tabelas dos
-- eventos (0045).
--
-- Idempotente. Depende da 0045.
--
--   psql "$SUPABASE_DB_URL" -f supabase/migrations/0050_events_media.sql
--
-- ═══════════════════════════════════════════════════════════════════════════

begin;

alter table public.events
  add column if not exists cover_wide text,
  add column if not exists poster_url text,
  add column if not exists programme  text;

comment on column public.events.cover_wide is 'A capa em largura inteira (até 1920 px). Nula: usa-se cover_large.';
comment on column public.events.poster_url is 'O cartaz do evento, aberto à parte na página pública.';
comment on column public.events.programme  is 'A programação, em texto simples.';

create table if not exists public.event_photos (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events (id) on delete cascade,
  url         text not null,
  thumb_url   text not null,
  title       text,
  caption     text,
  position    smallint not null default 0,
  created_at  timestamptz not null default now(),
  constraint event_photos_title_check   check (title is null or char_length(title) <= 80),
  constraint event_photos_caption_check check (caption is null or char_length(caption) <= 250)
);

create index if not exists event_photos_event_idx on public.event_photos (event_id, position, created_at);

comment on table public.event_photos is
  'A galeria da página pública de um evento: fotografias com ordem, título e legenda.';

alter table public.event_photos enable row level security;

drop policy if exists event_photos_select on public.event_photos;
create policy event_photos_select on public.event_photos
  for select to authenticated
  using (exists (
    select 1 from public.events e
     where e.id = event_id and public.can_see_partner(e.partner_id) and public.is_bo_allowed()));

revoke insert, update, delete on public.event_photos from anon, authenticated;

commit;

notify pgrst, 'reload schema';
