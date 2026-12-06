-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · Entrega de 6 de dezembro de 2026 · dados a acertar em produção
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Dois acertos de dados pedidos pelo Ivandro. Nada de esquema.
--
--   C-05 · o "TESTE VIP" de novembro está outra vez ativo: desativa-se (o link
--          dele passa a dar 404). O "TESTE VIP 2" e o pedido WF-2612-0100
--          ficam como estão até o Ivandro fechar os testes dos Eventos.
--   3.3  · o Festival Exemplo Praia 2027 ganha o telefone do levantamento
--          (resposta A-2: +238 515 15 15). O local e os horários já lá estão.
--          Continua em Rascunho; o tipo "Teste esgotado" fica.
--
--   PGCLIENTENCODING=UTF8 psql "$SUPABASE_DB_URL" -f scripts/cleanup/entrega-2026-12-06.sql
--
-- Idempotente: correr duas vezes não muda nada à segunda.

begin;

update public.vip_clients
   set active = false,
       deactivated_at = now(),
       deactivated_by_email = 'fabio (entrega 6 dez, C-05)'
 where id = 'f3354ed5-83b6-413a-9a99-bcbb327e3532'
   and name = 'TESTE VIP'
   and active;

update public.events
   set pickup = jsonb_set(pickup, '{phones}', '["+238 515 15 15"]'::jsonb)
 where id = '6e9ddebe-332d-4c69-8046-f0fc90b20e09'
   and status = 'draft'
   and coalesce(jsonb_array_length(pickup -> 'phones'), 0) = 0;

select name, active, deactivated_at from public.vip_clients where id = 'f3354ed5-83b6-413a-9a99-bcbb327e3532';
select name, status, pickup -> 'place' as local, pickup -> 'hours' as horarios, pickup -> 'phones' as telefones
  from public.events where id = '6e9ddebe-332d-4c69-8046-f0fc90b20e09';

commit;
