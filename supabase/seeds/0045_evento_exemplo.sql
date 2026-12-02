-- WeeFly · Eventos VIP · secção 11 da especificação · o evento de exemplo.
--
-- "Criar como Rascunho em produção." Nasce RASCUNHO: só o back-office o vê e
-- o link /eventos/festival-exemplo-praia-2027 não abre até alguém o publicar.
-- Os dados são inventados.
--
-- Corre DEPOIS da migração 0045. Pode correr duas vezes: se o evento já
-- existir (pelo slug), não faz nada.
--
--   psql "$SUPABASE_DB_URL" \
--     -v organiser="email-do-ivandro@…" -v phone="+238 …" \
--     -f supabase/seeds/0045_evento_exemplo.sql
--
-- `organiser` é o contacto do "Organizador Teste" (só interno) e `phone` o
-- telefone da WeeFly que aparece no levantamento. Sem eles ficam vazios e
-- preenchem-se depois no ecrã do evento.

\if :{?organiser}
\else
  \set organiser ''
\endif
\if :{?phone}
\else
  \set phone ''
\endif

begin;

with operator as (
  select id from public.partners where is_operator order by created_at limit 1
),
new_event as (
  insert into public.events (
    partner_id, name, slug, lineup, description, starts_on, ends_on, doors_time,
    city, airport, venue_name, venue_address, organiser_name, organiser_contact,
    min_age, currency, pickup, status, created_by_email
  )
  select
    operator.id,
    'Festival Exemplo Praia 2027',
    'festival-exemplo-praia-2027',
    'Cartaz por anunciar',
    'Dois dias de música ao ar livre na Praia. Evento de teste da WeeFly.',
    date '2027-08-13',
    date '2027-08-14',
    time '18:00',
    'Praia',
    'RAI',
    'Recinto Exemplo',
    'Praia, Cabo Verde',
    'Organizador Teste',
    nullif(:'organiser', ''),
    18,
    'EUR',
    jsonb_build_object(
      'place', 'Loja Exemplo, Plateau, Praia',
      'address', '',
      'mapUrl', '',
      'zone', 'Balcão WeeFly no recinto, 13 e 14 de agosto, a partir das 16:00',
      'instructions', '',
      'phones', case when :'phone' = '' then '[]'::jsonb else jsonb_build_array(:'phone') end,
      'hours', jsonb_build_array(
        jsonb_build_object('day', '2027-08-12', 'from', '10:00', 'to', '19:00'),
        jsonb_build_object('day', '2027-08-13', 'from', '10:00', 'to', '19:00')
      )
    ),
    'draft',
    'seed'
  from operator
  where not exists (select 1 from public.events where slug = 'festival-exemplo-praia-2027')
  returning id
)
insert into public.event_ticket_types (event_id, name, description, price, capacity, position)
select new_event.id, type.name, type.description, type.price, type.capacity, type.position
  from new_event
 cross join (values
   ('Geral',          null::text,                                   6000::bigint, 200, 1),
   ('Zona VIP',       null,                                        15000,         50, 2),
   -- "Para testar o esgotado, cria um segundo tipo «Teste esgotado» com capacidade 2."
   ('Teste esgotado', 'Só para testar o esgotado. Apagar depois.',   100,          2, 3)
 ) as type (name, description, price, capacity, position);

commit;

select e.name, e.status, e.slug, count(t.id) as tipos
  from public.events e
  left join public.event_ticket_types t on t.event_id = e.id
 where e.slug = 'festival-exemplo-praia-2027'
 group by e.id;
