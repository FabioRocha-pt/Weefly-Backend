-- EMD-01..EMD-09 · a emissão direta, provada na base de dados.
--
--   D1  emitir cria o pedido nas tabelas de sempre, já emitido e arquivado
--   D2  a margem é preço + taxa − custo, e pode ser negativa
--   D3  pago: o pagamento entra já; a receber: só quando se marca como pago
--   D4  número de bilhete repetido é recusado (direta ativa ou emissão normal)
--   D5  12 algarismos e PNR curto são recusados
--   D6  depois de emitida não volta a emitir-se
--   D7  anular exige motivo, tira o pedido das contas e liberta os bilhetes
--   D8  marcar como pago só uma vez
--   D9  cada gesto fica na auditoria, com antes e depois
--   D10 as funções não se chamam pela sessão; a permissão nasce desligada
--
-- Numa transacção que acaba em rollback.

\set ON_ERROR_STOP 1

begin;

insert into public.partners (id, slug, commercial_name, is_operator, channels) values
  ('a1000000-0000-0000-0000-00000000000a', 'emd-op', 'Operador EMD', false, array['B2C', 'VIP']);

insert into public.vip_clients (id, partner_id, name, email, link_token, code) values
  ('a2000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-00000000000a', 'Vip EMD', 'vip@teste.emd',
   'emdemdemdemdemdemdemdemdemdemd001', 'emdtest1');

create function pg_temp.ok(p_label text, p_cond boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_cond, false) then raise exception 'FALHOU · %', p_label; end if;
  raise notice 'ok · %', p_label;
end $$;

create function pg_temp.payload(p_t1 text, p_t2 text, p_pay jsonb, p_vip boolean) returns jsonb language sql as $$
  select jsonb_build_object(
    'client', jsonb_build_object('name', 'Ana Teste', 'email', 'Ana@Teste.Emd', 'dialCode', '+238', 'phone', '9912345',
      'phoneE164', '+2389912345', 'country', 'CV', 'contactOrigin', 'whatsapp',
      'vipClientId', case when p_vip then 'a2000000-0000-0000-0000-00000000000a' end),
    'pnr', 'ab12cd', 'currency', 'CVE', 'cost', 5000000, 'price', 4500000, 'fee', 200000,
    'passengers', jsonb_build_array(
      jsonb_build_object('firstName', 'Ana', 'lastName', 'Teste', 'birthDate', '1990-01-02', 'type', 'adult', 'ticketNumber', p_t1),
      jsonb_build_object('firstName', 'Rui', 'lastName', 'Teste', 'birthDate', '2018-05-06', 'type', 'child', 'ticketNumber', p_t2)),
    'segments', jsonb_build_array(
      jsonb_build_object('direction', 'ida', 'carrier', 'tp', 'flightNumber', '1544', 'origin', 'rai', 'destination', 'lis',
        'departAt', '2027-01-10T08:30', 'arriveAt', '2027-01-10T14:10', 'cabin', 'economy',
        'baggage', jsonb_build_object('personal', true, 'cabinPieces', 1, 'cabinKg', '8', 'checkedPieces', 1, 'checkedKg', '23')),
      jsonb_build_object('direction', 'volta', 'carrier', 'TP', 'flightNumber', '1543', 'origin', 'LIS', 'destination', 'RAI',
        'departAt', '2027-01-20T15:00', 'arriveAt', '2027-01-20T17:40', 'cabin', 'economy',
        'baggage', jsonb_build_object('cabinPieces', 1, 'checkedPieces', 2))),
    'payment', p_pay)
$$;

insert into public.direct_issues (id, partner_id, created_by_email, payload) values
  ('a3000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-00000000000a', 'd@teste.emd',
   pg_temp.payload('0471234567890', '0471234567891',
     '{"status":"paid","method":"vinti4","date":"2026-12-06","reference":"REF1"}', true)),
  ('a3000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-00000000000a', 'd@teste.emd',
   pg_temp.payload('0471234567890', '0471234567892',
     '{"status":"receivable","expectedDate":"2026-12-01"}', false)),
  ('a3000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-00000000000a', 'd@teste.emd',
   pg_temp.payload('047123456789', '0471234567893',
     '{"status":"paid","method":"cash","date":"2026-12-06"}', false));

do $$
declare
  r record;
  v_case uuid;
  v_case2 uuid;
begin
  -- D1
  select * into r from public.direct_issue_emit('a3000000-0000-0000-0000-000000000001', 'tok-emd-teste-1', null, 'd@teste.emd', 'Dominik');
  v_case := r.case_id;
  perform pg_temp.ok('D1 · a referência é a normal (WF-AAMM-NNNN)', r.reference ~ '^WF-[0-9]{4}-[0-9]{4,}$');
  perform pg_temp.ok('D1 · o caso nasce emitido, arquivado e VIP',
    (select stage = 'emitido' and closed_at is not null and closed_reason = 'emitido' and channel = 'vip'
            and pnr = 'AB12CD' and issued_at is not null and cost_real = 5000000
       from public.booking_cases where id = v_case));
  perform pg_temp.ok('D1 · ida e volta, com as datas dos voos',
    (select trip_type = 'round_trip' and origin = 'RAI' and destination = 'LIS'
            and depart_date = '2027-01-10' and return_date = '2027-01-20' and adults = 1 and children = 1
       from public.trip_requests t join public.booking_cases c on c.trip_request_id = t.id where c.id = v_case));
  perform pg_temp.ok('D1 · dois voos, dois passageiros com bilhete, oferta escolhida',
    (select count(*) from public.case_offer_segments s join public.case_offers o on o.id = s.offer_id
       join public.case_proposals p on p.id = o.proposal_id where p.case_id = v_case) = 2
    and (select count(*) from public.case_passengers where case_id = v_case and ticket_number ~ '^[0-9]{13}$') = 2
    and (select status = 'publicada' and selected_offer_id is not null from public.case_proposals where case_id = v_case));
  perform pg_temp.ok('D1 · o email do cliente fica em minúsculas, num lead só',
    (select count(*) from public.leads where partner_id = 'a1000000-0000-0000-0000-00000000000a' and email = 'ana@teste.emd') = 1);

  -- D2
  perform pg_temp.ok('D2 · margem = preço + taxa − custo (negativa)',
    (select margin = -300000 and status = 'issued' from public.direct_issues where id = 'a3000000-0000-0000-0000-000000000001'));

  -- D3
  perform pg_temp.ok('D3 · pago: o pagamento entra com o preço mais a taxa',
    (select count(*) = 1 and min(amount) = 4700000 and min(status) = 'COMPLETED' and min(method) = 'vinti4'
       from public.case_payments where case_id = v_case));

  -- D4
  begin
    perform public.direct_issue_emit('a3000000-0000-0000-0000-000000000002', 'tok-emd-teste-2', null, 'd@teste.emd', 'Dominik');
    raise exception 'FALHOU · D4 · um bilhete repetido entrou';
  exception when others then
    if sqlerrm not like '%direct_issue_ticket_used%' then raise; end if;
    raise notice 'ok · D4 · bilhete já usado noutra emissão é recusado';
  end;

  -- D5
  begin
    perform public.direct_issue_emit('a3000000-0000-0000-0000-000000000003', 'tok-emd-teste-3', null, 'd@teste.emd', 'Dominik');
    raise exception 'FALHOU · D5 · um bilhete de 12 algarismos entrou';
  exception when others then
    if sqlerrm not like '%direct_issue_ticket_format%' then raise; end if;
    raise notice 'ok · D5 · bilhete com 12 algarismos é recusado';
  end;
  update public.direct_issues set payload = jsonb_set(payload, '{pnr}', '"AB12"') where id = 'a3000000-0000-0000-0000-000000000003';
  begin
    perform public.direct_issue_emit('a3000000-0000-0000-0000-000000000003', 'tok-emd-teste-3', null, 'd@teste.emd', 'Dominik');
    raise exception 'FALHOU · D5 · um PNR curto entrou';
  exception when others then
    if sqlerrm not like '%direct_issue_pnr%' then raise; end if;
    raise notice 'ok · D5 · sem PNR de 6 caracteres não emite';
  end;
  perform pg_temp.ok('D5 · o rascunho recusado continua rascunho e sem pedido',
    (select status = 'draft' and case_id is null from public.direct_issues where id = 'a3000000-0000-0000-0000-000000000003'));

  -- D6
  begin
    perform public.direct_issue_emit('a3000000-0000-0000-0000-000000000001', 'tok-emd-teste-x', null, 'd@teste.emd', 'Dominik');
    raise exception 'FALHOU · D6 · emitiu duas vezes';
  exception when others then
    if sqlerrm not like '%direct_issue_not_draft%' then raise; end if;
    raise notice 'ok · D6 · uma emissão registada não volta a emitir-se';
  end;

  -- D7
  begin
    perform public.direct_issue_void('a3000000-0000-0000-0000-000000000001', '  ', null, 'd@teste.emd');
    raise exception 'FALHOU · D7 · anulou sem motivo';
  exception when others then
    if sqlerrm not like '%direct_issue_void_reason%' then raise; end if;
    raise notice 'ok · D7 · anular sem motivo é recusado';
  end;
  perform public.direct_issue_void('a3000000-0000-0000-0000-000000000001', 'Nome errado', null, 'd@teste.emd');
  perform pg_temp.ok('D7 · a anulada sai das contas (sem issued_at) e o pedido fica cancelado',
    (select stage = 'cancelado' and issued_at is null and pnr is null from public.booking_cases where id = v_case)
    and (select status = 'voided' and void_reason = 'Nome errado' from public.direct_issues where id = 'a3000000-0000-0000-0000-000000000001'));
  perform pg_temp.ok('D7 · os bilhetes da anulada ficam livres',
    not exists (select 1 from public.direct_issue_tickets where issue_id = 'a3000000-0000-0000-0000-000000000001' and active)
    and not exists (select 1 from public.case_passengers where case_id = v_case and ticket_number is not null));

  select * into r from public.direct_issue_emit('a3000000-0000-0000-0000-000000000002', 'tok-emd-teste-2', null, 'd@teste.emd', 'Dominik');
  v_case2 := r.case_id;
  perform pg_temp.ok('D7 · a correção emite com o bilhete que a anulada libertou', v_case2 is not null);

  -- D3 · D8
  perform pg_temp.ok('D3 · a receber: sem pagamento até ser marcada como paga',
    not exists (select 1 from public.case_payments where case_id = v_case2)
    and (select payment_status = 'receivable' and expected_date = '2026-12-01' from public.direct_issues where id = 'a3000000-0000-0000-0000-000000000002')
    and (select channel = 'publico' from public.booking_cases where id = v_case2));
  perform public.direct_issue_mark_paid('a3000000-0000-0000-0000-000000000002', 'transfer', '2026-12-07', 'TRF9', null, null, null, 'd@teste.emd');
  perform pg_temp.ok('D8 · marcada como paga: o pagamento entra e o estado muda',
    (select count(*) = 1 from public.case_payments where case_id = v_case2 and status = 'COMPLETED' and method = 'transfer')
    and (select payment_status = 'paid' and payment_reference = 'TRF9' from public.direct_issues where id = 'a3000000-0000-0000-0000-000000000002'));
  begin
    perform public.direct_issue_mark_paid('a3000000-0000-0000-0000-000000000002', 'transfer', '2026-12-07', 'TRF9', null, null, null, 'd@teste.emd');
    raise exception 'FALHOU · D8 · marcou como paga duas vezes';
  exception when others then
    if sqlerrm not like '%direct_issue_not_receivable%' then raise; end if;
    raise notice 'ok · D8 · só se marca como paga uma vez';
  end;

  -- D9
  perform pg_temp.ok('D9 · emissão, anulação e pagamento na auditoria, com antes e depois',
    (select count(*) from public.direct_issue_log where issue_id::text like 'a3000000-%' and action = 'issued' and actor_email = 'd@teste.emd' and after ->> 'cost' = '5000000') = 2
    and (select count(*) from public.direct_issue_log where issue_id::text like 'a3000000-%' and action = 'voided' and before ->> 'status' = 'issued' and after ->> 'status' = 'voided') = 1
    and (select count(*) from public.direct_issue_log where issue_id::text like 'a3000000-%' and action = 'payment_marked'
           and before ->> 'payment_status' = 'receivable' and after ->> 'payment_status' = 'paid') = 1);

  -- D10
  perform pg_temp.ok('D10 · a sessão (authenticated) não chama as funções',
    not has_function_privilege('authenticated', 'public.direct_issue_emit(uuid, text, uuid, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.direct_issue_void(uuid, text, uuid, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.direct_issue_mark_paid(uuid, text, date, text, text, text, uuid, text)', 'execute'));
  perform pg_temp.ok('D10 · a permissão nasce desligada',
    (select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'bo_allowlist' and column_name = 'direct_issue') = 'false');
end $$;

rollback;
