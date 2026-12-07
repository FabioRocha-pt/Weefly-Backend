-- WeeFly Pro Cars · Fase 1 simplificada (CAR1-00 a CAR1-07), provada na base de dados.
--
--   C1  o público só vê um carro com 3 fotos, preço, seguro e inspeção válidos e estado Disponível
--   C2  um documento que caduca tira o carro sozinho do que é público
--   C3  desligar o produto Carros da empresa tira os carros dela do que é público
--   C4  a empresa de teste vai marcada (o /carros deixa-a de fora)
--   C5  a matrícula é única dentro da empresa; outra empresa pode ter a mesma
--   C6  um carro tem no máximo 12 fotos; a loja de um carro é da mesma empresa
--   C7  cada empresa vê só a sua frota e as suas lojas; uma sessão não escreve
--   C8  o agente de país vê os pedidos que fez, não os dos outros; o Admin vê todos
--   C9  o registo das decisões não se altera; uma sessão não o apaga
--   C10 o público (anon) e uma sessão não leem a vista car_public
--
-- Numa transacção que acaba em rollback.

\set ON_ERROR_STOP 1

begin;

-- Com nome nos metadados: há bases em que o perfil criado pelo trigger o exige.
insert into auth.users (id, email, raw_user_meta_data)
select id::uuid, email, jsonb_build_object('first_name', 'Teste', 'last_name', 'Carros', 'country', 'CV', 'phone', '+2389900000')
  from (values
  ('c0000000-0000-0000-0000-00000000000a', 'gerente@carros-a.test'),
  ('c0000000-0000-0000-0000-00000000000b', 'gerente@carros-b.test'),
  ('c0000000-0000-0000-0000-00000000000c', 'agente@pais-x.test'),
  ('c0000000-0000-0000-0000-00000000000d', 'agente@pais-y.test'),
  ('c0000000-0000-0000-0000-00000000000e', 'admin@weefly.test')) u(id, email);

insert into public.partners (id, slug, commercial_name, sell_enabled, sell_mode, channels, agent_menus, country) values
  ('c1000000-0000-0000-0000-00000000000a', 'carros-a-test', 'Carros A', true, 'reseller', '{}', array['cars'], 'CV'),
  ('c1000000-0000-0000-0000-00000000000b', 'carros-b-test', 'Carros B', true, 'reseller', '{}', array['cars'], 'CV'),
  ('c1000000-0000-0000-0000-00000000000c', 'pais-x-test',   'Agente X', true, 'reseller', array['B2C'], array['flights'], 'CV'),
  ('c1000000-0000-0000-0000-00000000000d', 'pais-y-test',   'Agente Y', true, 'reseller', array['B2C'], array['flights'], 'MZ');

insert into public.bo_allowlist (email, label, partner_id, role_id) values
  ('gerente@carros-a.test', 'A', 'c1000000-0000-0000-0000-00000000000a', 'partner_admin'),
  ('gerente@carros-b.test', 'B', 'c1000000-0000-0000-0000-00000000000b', 'partner_admin'),
  ('agente@pais-x.test',    'X', 'c1000000-0000-0000-0000-00000000000c', 'partner_admin'),
  ('agente@pais-y.test',    'Y', 'c1000000-0000-0000-0000-00000000000d', 'partner_admin');
insert into public.bo_allowlist (email, label, partner_id, role_id, cross_partner) values
  ('admin@weefly.test', 'Admin', public.default_partner_id(), 'weefly_admin', true);

insert into public.car_shops (id, partner_id, name, region) values
  ('c2000000-0000-0000-0000-00000000000a', 'c1000000-0000-0000-0000-00000000000a', 'Loja A', 'Praia'),
  ('c2000000-0000-0000-0000-00000000000b', 'c1000000-0000-0000-0000-00000000000b', 'Loja B', 'Mindelo');

-- Seis carros da empresa A: um completo e cinco com uma falha cada.
insert into public.car_vehicles (id, partner_id, shop_id, brand, model, year, plate, category, transmission, fuel, seats, doors, price_day, status, on_storefront, on_weefly) values
  ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'Completo',   2022, 'AA0001', 'economy', 'manual', 'petrol', 5, 5, 4500, 'available', true, true),
  ('c3000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'DuasFotos',  2022, 'AA0002', 'economy', 'manual', 'petrol', 5, 5, 4500, 'available', true, true),
  ('c3000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'SemPreco',   2022, 'AA0003', 'economy', 'manual', 'petrol', 5, 5, null, 'available', true, true),
  ('c3000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'SeguroFora', 2022, 'AA0004', 'economy', 'manual', 'petrol', 5, 5, 4500, 'available', true, true),
  ('c3000000-0000-0000-0000-000000000005', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'SemInspecao',2022, 'AA0005', 'economy', 'manual', 'petrol', 5, 5, 4500, 'available', true, true),
  ('c3000000-0000-0000-0000-000000000006', 'c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Toyota', 'Oculto',     2022, 'AA0006', 'economy', 'manual', 'petrol', 5, 5, 4500, 'hidden',    true, true);

insert into public.car_vehicle_photos (vehicle_id, path, url, position)
select v.id, 'p/' || v.plate || '/' || n, 'https://exemplo.test/' || v.plate || '/' || n, n
  from public.car_vehicles v, generate_series(1, 3) n
 where v.partner_id = 'c1000000-0000-0000-0000-00000000000a' and v.model <> 'DuasFotos';
insert into public.car_vehicle_photos (vehicle_id, path, url, position)
select 'c3000000-0000-0000-0000-000000000002', 'p/2/' || n, 'https://exemplo.test/2/' || n, n from generate_series(1, 2) n;

insert into public.car_vehicle_documents (vehicle_id, kind, valid_until)
select v.id, k.kind,
       case when v.model = 'SeguroFora' and k.kind = 'insurance' then current_date - 1 else current_date + 100 end
  from public.car_vehicles v, (values ('insurance'), ('inspection')) k(kind)
 where v.partner_id = 'c1000000-0000-0000-0000-00000000000a'
   and not (v.model = 'SemInspecao' and k.kind = 'inspection');

create function pg_temp.ok(p_label text, p_cond boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_cond, false) then raise exception 'FALHOU · %', p_label; end if;
  raise notice 'ok · %', p_label;
end $$;

create function pg_temp.as_user(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  execute 'set local role authenticated';
end $$;

-- ── C1 a C4 · o que é público ────────────────────────────────────────────────

do $$
declare n int; models text;
begin
  select count(*), string_agg(model, ',') into n, models from public.car_public where partner_id = 'c1000000-0000-0000-0000-00000000000a';
  perform pg_temp.ok('C1 · só o carro completo é público (' || coalesce(models, '-') || ')', n = 1 and models = 'Completo');

  update public.car_vehicle_documents set valid_until = current_date
   where vehicle_id = 'c3000000-0000-0000-0000-000000000001' and kind = 'inspection';
  perform pg_temp.ok('C2 · no último dia de validade ainda é público',
    exists (select 1 from public.car_public where id = 'c3000000-0000-0000-0000-000000000001'));
  update public.car_vehicle_documents set valid_until = current_date - 1
   where vehicle_id = 'c3000000-0000-0000-0000-000000000001' and kind = 'inspection';
  perform pg_temp.ok('C2 · com a inspeção caducada sai sozinho',
    not exists (select 1 from public.car_public where id = 'c3000000-0000-0000-0000-000000000001'));
  update public.car_vehicle_documents set valid_until = current_date + 100
   where vehicle_id = 'c3000000-0000-0000-0000-000000000001' and kind = 'inspection';

  update public.partners set agent_menus = array['flights'] where id = 'c1000000-0000-0000-0000-00000000000a';
  perform pg_temp.ok('C3 · com o produto Carros desligado nada é público',
    not exists (select 1 from public.car_public where partner_id = 'c1000000-0000-0000-0000-00000000000a'));
  update public.partners set agent_menus = array['cars'] where id = 'c1000000-0000-0000-0000-00000000000a';

  perform pg_temp.ok('C4 · por defeito a empresa não é de teste',
    (select not partner_is_test from public.car_public where id = 'c3000000-0000-0000-0000-000000000001'));
  update public.partners set is_test = true where id = 'c1000000-0000-0000-0000-00000000000a';
  perform pg_temp.ok('C4 · a empresa de teste vai marcada na vista',
    (select partner_is_test from public.car_public where id = 'c3000000-0000-0000-0000-000000000001'));
end $$;

-- ── C5 · C6 · regras da frota ────────────────────────────────────────────────

do $$
begin
  begin
    insert into public.car_vehicles (partner_id, shop_id, brand, model, year, plate, category, transmission, fuel, seats, doors)
    values ('c1000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-00000000000a', 'Kia', 'Repetido', 2020, 'AA0001', 'suv', 'manual', 'diesel', 5, 5);
    raise exception 'FALHOU · C5 · matrícula repetida na mesma empresa';
  exception when unique_violation then
    raise notice 'ok · C5 · a matrícula é única dentro da empresa';
  end;

  insert into public.car_vehicles (id, partner_id, shop_id, brand, model, year, plate, category, transmission, fuel, seats, doors)
  values ('c3000000-0000-0000-0000-00000000000b', 'c1000000-0000-0000-0000-00000000000b', 'c2000000-0000-0000-0000-00000000000b', 'Kia', 'DaB', 2020, 'AA0001', 'suv', 'manual', 'diesel', 5, 5);
  raise notice 'ok · C5 · outra empresa pode ter a mesma matrícula';

  begin
    insert into public.car_vehicles (partner_id, shop_id, brand, model, year, plate, category, transmission, fuel, seats, doors)
    values ('c1000000-0000-0000-0000-00000000000b', 'c2000000-0000-0000-0000-00000000000a', 'Kia', 'LojaAlheia', 2020, 'BB0002', 'suv', 'manual', 'diesel', 5, 5);
    raise exception 'FALHOU · C6 · carro numa loja de outra empresa';
  exception when check_violation then
    raise notice 'ok · C6 · a loja de um carro é da mesma empresa';
  end;

  insert into public.car_vehicle_photos (vehicle_id, path, url, position)
  select 'c3000000-0000-0000-0000-000000000001', 'x/' || n, 'https://exemplo.test/x/' || n, n from generate_series(4, 12) n;
  begin
    insert into public.car_vehicle_photos (vehicle_id, path, url, position)
    values ('c3000000-0000-0000-0000-000000000001', 'x/13', 'https://exemplo.test/x/13', 13);
    raise exception 'FALHOU · C6 · a 13.ª foto entrou';
  exception when check_violation then
    raise notice 'ok · C6 · um carro tem no máximo 12 fotos';
  end;
end $$;

-- ── C8 · C9 · pedidos de parceiro local (dados) ──────────────────────────────

insert into public.local_partner_requests (id, registered_by_partner, registered_by_email, country, commercial_name, legal_name, nif, city, address, contact_name, contact_email, contact_phone) values
  ('c4000000-0000-0000-0000-00000000000a', 'c1000000-0000-0000-0000-00000000000c', 'agente@pais-x.test', 'CV', 'Pedido de X', 'X, Lda', '1', 'Praia',  'Rua 1', 'Ana', 'ana@x.test', '+2389911111'),
  ('c4000000-0000-0000-0000-00000000000b', 'c1000000-0000-0000-0000-00000000000d', 'agente@pais-y.test', 'MZ', 'Pedido de Y', 'Y, Lda', '2', 'Maputo', 'Rua 2', 'Rui', 'rui@y.test', '+258841111111');
insert into public.local_partner_log (request_id, action, actor_email) values
  ('c4000000-0000-0000-0000-00000000000a', 'created', 'agente@pais-x.test');

do $$
begin
  perform pg_temp.ok('C8 · um pedido novo nasce Pendente e só com Carros',
    (select status = 'pending' and products = array['cars'] from public.local_partner_requests where id = 'c4000000-0000-0000-0000-00000000000a'));
  begin
    update public.local_partner_log set note = 'mudado' where request_id = 'c4000000-0000-0000-0000-00000000000a';
    raise exception 'FALHOU · C9 · o registo foi alterado';
  exception when restrict_violation then
    raise notice 'ok · C9 · o registo não se altera';
  end;
end $$;

-- ── C7 · C8 · C10 · como cada sessão ─────────────────────────────────────────

do $$
declare n int;
begin
  perform pg_temp.as_user('c0000000-0000-0000-0000-00000000000a');
  select count(*) into n from public.car_vehicles;
  perform pg_temp.ok('C7 · a empresa A vê os seus seis carros e nenhum da B', n = 6);
  select count(*) into n from public.car_shops;
  perform pg_temp.ok('C7 · a empresa A vê só a sua loja', n = 1);
  select count(*) into n from public.local_partner_requests;
  perform pg_temp.ok('C8 · uma empresa de carros não vê pedidos', n = 0);

  begin
    insert into public.car_shops (partner_id, name, region) values ('c1000000-0000-0000-0000-00000000000a', 'Pela sessão', 'Sal');
    raise exception 'FALHOU · C7 · a sessão criou uma loja';
  exception when insufficient_privilege then
    raise notice 'ok · C7 · a sessão não cria lojas (só o servidor)';
  end;
  begin
    update public.car_vehicles set price_day = 1 where id = 'c3000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU · C7 · a sessão mudou um carro';
  exception when insufficient_privilege then
    raise notice 'ok · C7 · a sessão não muda carros (só o servidor)';
  end;
  begin
    perform 1 from public.car_public limit 1;
    raise exception 'FALHOU · C10 · uma sessão leu car_public';
  exception when insufficient_privilege then
    raise notice 'ok · C10 · uma sessão não lê a vista car_public';
  end;
  reset role;

  perform pg_temp.as_user('c0000000-0000-0000-0000-00000000000b');
  select count(*) into n from public.car_vehicles;
  perform pg_temp.ok('C7 · a empresa B vê só o seu carro', n = 1);
  reset role;

  perform pg_temp.as_user('c0000000-0000-0000-0000-00000000000c');
  perform pg_temp.ok('C8 · o agente X vê o pedido que fez',
    exists (select 1 from public.local_partner_requests where id = 'c4000000-0000-0000-0000-00000000000a'));
  perform pg_temp.ok('C8 · e não vê o do agente Y',
    not exists (select 1 from public.local_partner_requests where id = 'c4000000-0000-0000-0000-00000000000b'));
  select count(*) into n from public.car_vehicles;
  perform pg_temp.ok('C8 · o agente de país não vê a frota do parceiro', n = 0);
  begin
    update public.local_partner_requests set status = 'approved' where id = 'c4000000-0000-0000-0000-00000000000a';
    raise exception 'FALHOU · C8 · o agente aprovou o próprio pedido';
  exception when insufficient_privilege then
    raise notice 'ok · C8 · o agente não decide (só o servidor, pelo Admin)';
  end;
  begin
    delete from public.local_partner_log where request_id = 'c4000000-0000-0000-0000-00000000000a';
    raise exception 'FALHOU · C9 · uma sessão apagou o registo';
  exception when insufficient_privilege then
    raise notice 'ok · C9 · uma sessão não apaga o registo';
  end;
  reset role;

  perform pg_temp.as_user('c0000000-0000-0000-0000-00000000000e');
  select count(*) into n from public.local_partner_requests where id in ('c4000000-0000-0000-0000-00000000000a', 'c4000000-0000-0000-0000-00000000000b');
  perform pg_temp.ok('C8 · o Admin WeeFly vê os pedidos de todos os países', n = 2);
  reset role;

  execute 'set local role anon';
  begin
    perform 1 from public.car_public limit 1;
    raise exception 'FALHOU · C10 · o público leu car_public';
  exception when insufficient_privilege then
    raise notice 'ok · C10 · o público não lê a vista car_public';
  end;
  reset role;
end $$;

rollback;
