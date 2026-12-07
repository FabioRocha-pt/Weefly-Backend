-- Cars · Fase A, parte 1 (A1 a A6) · o isolamento entre empresas, provado na base.
--
--   C1  a equipa da empresa A lê a empresa, as lojas e a equipa de A
--   C2  a equipa de A não lê nada de B (empresa, lojas, equipa, auditoria)
--   C3  só o Administrador lê a auditoria da empresa
--   C4  desativado, ou com a empresa suspensa, não lê nada
--   C5  ninguém escreve pela sessão: lojas, equipa, empresa, registo
--   C6  o parceiro de país lê só os registos e as empresas que registou
--   C7  o Admin WeeFly lê tudo; quem não tem sessão não lê nada
--   C8  um subdomínio não é de um parceiro e de uma empresa de carros
--   C9  recusar e pedir documentos exigem texto; aprovar exige a empresa
--   C10 a conta da equipa não vira pedido de empresa pendente (Admin → Contas)
--   C11 a auditoria não se altera
--
-- Numa transacção que acaba em rollback.

\set ON_ERROR_STOP 1

begin;

create function pg_temp.ok(p_label text, p_cond boolean) returns void language plpgsql as $$
begin
  if not coalesce(p_cond, false) then raise exception 'FALHOU · %', p_label; end if;
  raise notice 'ok · %', p_label;
end $$;

-- Conta as linhas que a sessão `p_user` vê com `p_sql` (um select count(*)).
create function pg_temp.sees(p_user uuid, p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  execute 'set local role ' || case when p_user is null then 'anon' else 'authenticated' end;
  begin
    execute p_sql into n;
  exception when insufficient_privilege then
    n := -1;
  end;
  execute 'reset role';
  return n;
end $$;

-- Tenta escrever pela sessão; devolve o número de linhas afectadas, -1 se recusado.
create function pg_temp.writes(p_user uuid, p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  execute 'set local role authenticated';
  begin
    execute p_sql;
    get diagnostics n = row_count;
  exception when insufficient_privilege then
    n := -1;
  end;
  execute 'reset role';
  return n;
end $$;

insert into public.partners (id, slug, commercial_name, is_operator, cars_registrar) values
  ('c1000000-0000-0000-0000-00000000000a', 'cars-parc-a', 'Parceiro A', false, true),
  ('c1000000-0000-0000-0000-00000000000b', 'cars-parc-b', 'Parceiro B', false, true);

insert into auth.users (id, email, raw_user_meta_data) values
  ('c2000000-0000-0000-0000-000000000001', 'admin@a.cars', '{"first_name":"T","last_name":"Este"}'),
  ('c2000000-0000-0000-0000-000000000002', 'balcao@a.cars', '{"first_name":"T","last_name":"Este"}'),
  ('c2000000-0000-0000-0000-000000000003', 'admin@b.cars', '{"first_name":"T","last_name":"Este"}'),
  ('c2000000-0000-0000-0000-000000000004', 'agente@parc-a.cars', '{"first_name":"T","last_name":"Este"}'),
  ('c2000000-0000-0000-0000-000000000005', 'agente@parc-b.cars', '{"first_name":"T","last_name":"Este"}'),
  ('c2000000-0000-0000-0000-000000000006', 'saiu@a.cars', '{"first_name":"T","last_name":"Este"}');

insert into public.bo_allowlist (email, label, partner_id, role_id) values
  ('agente@parc-a.cars', 'Agente A', 'c1000000-0000-0000-0000-00000000000a', 'partner_admin'),
  ('agente@parc-b.cars', 'Agente B', 'c1000000-0000-0000-0000-00000000000b', 'partner_admin');

insert into public.car_companies (id, slug, commercial_name, parent_partner_id) values
  ('c3000000-0000-0000-0000-00000000000a', 'carros-a', 'Carros A', 'c1000000-0000-0000-0000-00000000000a'),
  ('c3000000-0000-0000-0000-00000000000b', 'carros-b', 'Carros B', 'c1000000-0000-0000-0000-00000000000b');

insert into public.car_shops (company_id, name) values
  ('c3000000-0000-0000-0000-00000000000a', 'Loja A1'),
  ('c3000000-0000-0000-0000-00000000000a', 'Loja A2'),
  ('c3000000-0000-0000-0000-00000000000b', 'Loja B1');

insert into public.car_staff (company_id, user_id, email, name, role, active) values
  ('c3000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-000000000001', 'admin@a.cars', 'Admin A', 'admin', true),
  ('c3000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-000000000002', 'balcao@a.cars', 'Balcão A', 'desk', true),
  ('c3000000-0000-0000-0000-00000000000a', 'c2000000-0000-0000-0000-000000000006', 'saiu@a.cars', 'Saiu A', 'admin', false),
  ('c3000000-0000-0000-0000-00000000000b', 'c2000000-0000-0000-0000-000000000003', 'admin@b.cars', 'Admin B', 'admin', true);

insert into public.car_audit (company_id, actor_email, action) values
  ('c3000000-0000-0000-0000-00000000000a', 'admin@a.cars', 'shop_created'),
  ('c3000000-0000-0000-0000-00000000000b', 'admin@b.cars', 'shop_created');

insert into public.car_company_requests
  (id, registered_by_partner, registered_by_email, commercial_name, legal_name, nif, country, city, address,
   contact_name, contact_email, contact_phone) values
  ('c4000000-0000-0000-0000-00000000000a', 'c1000000-0000-0000-0000-00000000000a', 'agente@parc-a.cars',
   'Pedido A', 'Pedido A Lda', '111', 'CV', 'Praia', 'Rua 1', 'Ana', 'ana@a.cars', '+2389911111'),
  ('c4000000-0000-0000-0000-00000000000b', 'c1000000-0000-0000-0000-00000000000b', 'agente@parc-b.cars',
   'Pedido B', 'Pedido B Lda', '222', 'CV', 'Mindelo', 'Rua 2', 'Rui', 'rui@b.cars', '+2389922222');

do $$
declare
  admin_a uuid := 'c2000000-0000-0000-0000-000000000001';
  desk_a  uuid := 'c2000000-0000-0000-0000-000000000002';
  admin_b uuid := 'c2000000-0000-0000-0000-000000000003';
  parc_a  uuid := 'c2000000-0000-0000-0000-000000000004';
  gone_a  uuid := 'c2000000-0000-0000-0000-000000000006';
  n bigint;
begin
  -- C1
  perform pg_temp.ok('C1 a equipa de A vê a empresa A', pg_temp.sees(admin_a, $q$select count(*) from public.car_companies where slug = 'carros-a'$q$) = 1);
  perform pg_temp.ok('C1 a equipa de A vê as 2 lojas de A', pg_temp.sees(desk_a, 'select count(*) from public.car_shops') = 2);
  perform pg_temp.ok('C1 a equipa de A vê a equipa de A', pg_temp.sees(desk_a, 'select count(*) from public.car_staff') = 3);

  -- C2
  perform pg_temp.ok('C2 A não vê a empresa B', pg_temp.sees(admin_a, $q$select count(*) from public.car_companies where slug = 'carros-b'$q$) = 0);
  perform pg_temp.ok('C2 A não vê lojas de B', pg_temp.sees(admin_a, $q$select count(*) from public.car_shops where name = 'Loja B1'$q$) = 0);
  perform pg_temp.ok('C2 A não vê a equipa de B', pg_temp.sees(admin_a, $q$select count(*) from public.car_staff where email = 'admin@b.cars'$q$) = 0);
  perform pg_temp.ok('C2 A não vê a auditoria de B', pg_temp.sees(admin_a, $q$select count(*) from public.car_audit where actor_email = 'admin@b.cars'$q$) = 0);
  perform pg_temp.ok('C2 B vê só a sua loja', pg_temp.sees(admin_b, 'select count(*) from public.car_shops') = 1);
  perform pg_temp.ok('C2 a equipa de carros não vê registos', pg_temp.sees(admin_a, 'select count(*) from public.car_company_requests') = 0);

  -- C3
  perform pg_temp.ok('C3 o Administrador lê a auditoria', pg_temp.sees(admin_a, 'select count(*) from public.car_audit') = 1);
  perform pg_temp.ok('C3 o Balcão não lê a auditoria', pg_temp.sees(desk_a, 'select count(*) from public.car_audit') = 0);

  -- C4
  perform pg_temp.ok('C4 desativado não vê lojas', pg_temp.sees(gone_a, 'select count(*) from public.car_shops') = 0);
  perform pg_temp.ok('C4 desativado não vê a empresa', pg_temp.sees(gone_a, 'select count(*) from public.car_companies') = 0);
  update public.car_companies set status = 'suspended', suspend_reason = 'teste' where slug = 'carros-a';
  perform pg_temp.ok('C4 empresa suspensa: a equipa não vê lojas', pg_temp.sees(admin_a, 'select count(*) from public.car_shops') = 0);
  perform pg_temp.ok('C4 empresa suspensa: nem a equipa', pg_temp.sees(admin_a, 'select count(*) from public.car_staff') = 0);
  update public.car_companies set status = 'active', suspend_reason = null where slug = 'carros-a';

  -- C5
  perform pg_temp.ok('C5 não cria lojas pela sessão',
    pg_temp.writes(admin_a, $q$insert into public.car_shops (company_id, name) values ('c3000000-0000-0000-0000-00000000000a', 'Pirata')$q$) = -1);
  perform pg_temp.ok('C5 não altera lojas de B', pg_temp.writes(admin_a, $q$update public.car_shops set name = 'X'$q$) = -1);
  perform pg_temp.ok('C5 não se promove a si próprio', pg_temp.writes(desk_a, $q$update public.car_staff set role = 'admin'$q$) = -1);
  perform pg_temp.ok('C5 não entra na equipa de B',
    pg_temp.writes(admin_a, $q$insert into public.car_staff (company_id, user_id, email, name, role) values ('c3000000-0000-0000-0000-00000000000b', 'c2000000-0000-0000-0000-000000000001', 'admin@a.cars', 'Intruso', 'admin')$q$) = -1);
  perform pg_temp.ok('C5 não altera a empresa', pg_temp.writes(admin_a, $q$update public.car_companies set plan = 'app'$q$) = -1);
  perform pg_temp.ok('C5 não apaga a auditoria', pg_temp.writes(admin_a, 'delete from public.car_audit') = -1);
  perform pg_temp.ok('C5 o parceiro não aprova o seu registo',
    pg_temp.writes(parc_a, $q$update public.car_company_requests set status = 'approved'$q$) = -1);

  -- C6
  perform pg_temp.ok('C6 o parceiro A vê o registo dele', pg_temp.sees(parc_a, 'select count(*) from public.car_company_requests') = 1);
  perform pg_temp.ok('C6 o parceiro A vê a empresa que registou', pg_temp.sees(parc_a, 'select count(*) from public.car_companies') = 1);
  perform pg_temp.ok('C6 o parceiro não vê a equipa da empresa', pg_temp.sees(parc_a, 'select count(*) from public.car_staff') = 0);
  perform pg_temp.ok('C6 o parceiro não vê as lojas', pg_temp.sees(parc_a, 'select count(*) from public.car_shops') = 0);

  -- C7
  perform pg_temp.ok('C7 sem sessão não lê empresas', pg_temp.sees(null, 'select count(*) from public.car_companies') in (0, -1));
  perform pg_temp.ok('C7 sem sessão não lê a equipa', pg_temp.sees(null, 'select count(*) from public.car_staff') in (0, -1));
  perform pg_temp.ok('C7 car_role fora da equipa é nulo',
    pg_temp.sees(admin_a, $q$select count(*) from (select public.car_role('c3000000-0000-0000-0000-00000000000b') r) x where r is not null$q$) = 0);

  -- C8
  begin
    insert into public.car_companies (slug, commercial_name) values ('cars-parc-a', 'Roubo de subdomínio');
    perform pg_temp.ok('C8 subdomínio de um parceiro recusado', false);
  exception when unique_violation then
    perform pg_temp.ok('C8 subdomínio de um parceiro recusado', true);
  end;
  begin
    insert into public.partners (slug, commercial_name) values ('carros-b', 'Parceiro por cima');
    perform pg_temp.ok('C8 parceiro com subdomínio de empresa de carros recusado', false);
  exception when unique_violation then
    perform pg_temp.ok('C8 parceiro com subdomínio de empresa de carros recusado', true);
  end;
  begin
    insert into public.car_companies (slug, commercial_name) values ('admin', 'Reservado');
    perform pg_temp.ok('C8 subdomínio reservado recusado', false);
  exception when check_violation then
    perform pg_temp.ok('C8 subdomínio reservado recusado', true);
  end;

  -- C9
  begin
    update public.car_company_requests set status = 'rejected' where id = 'c4000000-0000-0000-0000-00000000000a';
    perform pg_temp.ok('C9 recusar sem motivo é recusado', false);
  exception when check_violation then
    perform pg_temp.ok('C9 recusar sem motivo é recusado', true);
  end;
  begin
    update public.car_company_requests set status = 'more_docs', decision_note = ' ' where id = 'c4000000-0000-0000-0000-00000000000a';
    perform pg_temp.ok('C9 pedir documentos sem dizer quais é recusado', false);
  exception when check_violation then
    perform pg_temp.ok('C9 pedir documentos sem dizer quais é recusado', true);
  end;
  begin
    update public.car_company_requests set status = 'approved' where id = 'c4000000-0000-0000-0000-00000000000a';
    perform pg_temp.ok('C9 aprovar sem empresa é recusado', false);
  exception when check_violation then
    perform pg_temp.ok('C9 aprovar sem empresa é recusado', true);
  end;

  -- C11
  begin
    update public.car_audit set action = 'nada';
    perform pg_temp.ok('C11 a auditoria não se altera', false);
  exception when restrict_violation then
    perform pg_temp.ok('C11 a auditoria não se altera', true);
  end;
end $$;

-- C10 · só onde `auth.users` tem `raw_app_meta_data` (o Supabase a sério; o
-- stub dos testes não tem, e aí a função segue o caminho antigo).
do $$
declare n bigint;
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'auth' and table_name = 'users' and column_name = 'raw_app_meta_data') then
    execute $q$insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
               values ('c2000000-0000-0000-0000-0000000000f1', 'nova@equipa.cars', '{"weefly_account":"car_staff"}', '{"first_name":"Nova","last_name":"Pessoa"}'),
                      ('c2000000-0000-0000-0000-0000000000f2', 'nova@empresa.cars', '{}', '{"first_name":"Outra","last_name":"Pessoa"}')$q$;
    select count(*) into n from public.pro_accounts where user_id = 'c2000000-0000-0000-0000-0000000000f1';
    perform pg_temp.ok('C10 a conta da equipa não cria pedido de empresa', n = 0);
    select count(*) into n from public.pro_accounts where user_id = 'c2000000-0000-0000-0000-0000000000f2' and status = 'pending';
    perform pg_temp.ok('C10 uma conta normal continua a criar o pedido pendente', n = 1);
  else
    raise notice 'C10 saltado: auth.users sem raw_app_meta_data (stub)';
  end if;
end $$;

rollback;
