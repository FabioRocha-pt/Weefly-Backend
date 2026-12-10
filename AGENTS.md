# WeeFly Pro (Weefly-Backend)

Atualizado a 10 de dezembro de 2026. Escrito para outro assistente que pegue neste projeto no Legion.

## Onde está

- **Repositório (raiz deste ficheiro):** `C:\Users\fapir\Documents\Backup-Completo-FINAL\Backup-Windows-antigo\Projects\Projects\weefly\Weefly-Backend`
- **Ambiente de testes local (fora do repositório):** `C:\Users\fapir\Documents\Backup-Completo-FINAL\Backup-Windows-antigo\Projects\Projects\weefly\teste-local`
- **Cópias de segurança da base de dados:** `C:\Users\fapir\Documents\Backup-Completo-FINAL\Backup-Windows-antigo\Projects\Projects\weefly\backups`
- **Ramo de trabalho:** `update/2026-12-06-entrega`. O `main` é igual ao que está em produção (commit `6ae21c4`).

## O que o projeto faz

Plataforma da WeeFly (agência de viagens, Cabo Verde e outros países africanos), em `pro.weefly.africa`:

- **Concierge / price checker:** pedidos de passagens, propostas, pagamento e emissão de bilhetes.
- **Backoffice de agente** para a WeeFly Global (o operador) e para empresas parceiras, cada uma com o seu endereço `<empresa>.weefly.africa`.
- **Canais:** público, VIP, ministérios (B2G), Eventos VIP, Emissão direta.
- **Carros (Fase 1):** empresas locais de aluguer com frota, lojas e montra pública; contacto por WhatsApp, sem reservas nem pagamentos.

Técnica: Next.js 14 (App Router, server actions), Supabase (Postgres com RLS, Auth, Storage), Tailwind, Resend para email. Em produção corre num servidor EC2 com PM2. Textos em PT, EN e FR em `src/i18n`.

## Regras que não se podem quebrar

1. **O `.env.local` deste repositório aponta para a base de dados de PRODUÇÃO.** Não corras `npm run dev`, scripts de `scripts/` nem migrações a partir desta pasta. Não leias nem copies valores de `.env*` para lado nenhum.
2. **Nada se testa em produção** (decisão de 7 de dezembro). Testa-se no ambiente local descrito abaixo.
3. **Nada do que já está em produção muda sem decisão do Fábio ou do Ivandro.** O que toca no existente é assinalado no relatório.
4. **Commit, push e publicação só quando o Fábio pedir.** As migrações aplicam-se à mão em produção, depois de uma cópia de segurança.
5. Não arquivar nem apagar os registos de teste em produção (TESTE VIP 2, WF-2612-0100, tipo de bilhete "Teste esgotado") até o Ivandro dizer.

## Como verificar sem arrancar nada

Na raiz do repositório:

- Tipos: `npx tsc --noEmit -p .` (se aparecerem erros em `.next/types`, apagar `.next/types` e repetir).
- Compilação de produção: `npx next build` com a variável `RESEND_API_KEY` vazia nesse comando.
- Textos: `npm run i18n:check`.
- `npm run lint` dá erros de configuração em todos os ficheiros (regra `@typescript-eslint/no-unused-vars` não encontrada). Já era assim; não é sinal de defeito novo.

## Como arrancar e testar (ambiente local)

Tudo em `teste-local`, que não tem acesso a produção:

1. Abrir o Docker Desktop.
2. Em `teste-local`: `npx supabase start -x logflare,vector,imgproxy,edge-runtime,realtime,supavisor` (API na porta 54321, base de dados na 54322).
3. Depois de mexer no repositório: `sh teste-local/sync.sh` copia `src`, `supabase`, `scripts` e `public` para `teste-local/app`.
4. Em `teste-local/app`: `npx next dev -p 3100`.
5. Endereços: `http://pro.weefly.localhost:3100` (Pro) e `http://<empresa>.weefly.localhost:3100` (endereço de uma empresa, por exemplo `carros-exemplo-cv`).
6. Uma migração nova aplica-se com `psql -f` na base local (porta 54322).

Notas:

- `teste-local/app` tem o seu próprio `.env.local`, só com endereços locais. Nunca trocar ficheiros `.env*` entre as duas pastas.
- Contas de teste locais (a password é a mesma para todas e está com o Fábio; não fica escrita aqui):
  - `admin@teste.weefly`: Admin WeeFly (WeeFly Global), com Emissão direta ligada.
  - `parceiro@teste.weefly`: agente de país, empresa `cv-teste` (Cabo Verde, só Passagens).
  - `ivandro.carros@teste.weefly`: responsável da empresa de carros `carros-exemplo-cv`, marcada como empresa de teste.
- Uma conta criada por convite não tem password. No ambiente local define-se por SQL em `auth.users` (`encrypted_password` com `extensions.crypt` e `email_confirmed_at`).
- Ligação à base local: utilizador `supabase_admin`, em `127.0.0.1:54322`, base `postgres`. As chaves locais do Supabase estão em `teste-local/keys.json`.
- Estado atual da base local: empresa `carros-exemplo-cv` com 2 lojas, 5 carros (Toyota Yaris, Suzuki Jimny, Hyundai i10, Kia Sportage, Dacia Duster, cada um a ilustrar uma regra) e montra ligada; um pedido aprovado e um recusado ("Rent Sal").
- O ambiente local não envia email.
- Testes no browser: `teste-local/shots` (playwright-core a conduzir o Edge). Os guiões `f1a.mjs` a `f1g.mjs` são os testes de fecho do Carros; `emd.mjs` e `evt1.mjs` a `evt4.mjs` são os da Emissão direta e dos Eventos VIP. `tutorial.mjs` monta um PDF a partir de um JSON com passos e imagens.
- Testes de base de dados: `supabase/tests/*.sql`, cada um numa transação que acaba em rollback. Na base local só o `test_cars_fase1.sql` corre tal como está; os outros falham ao criar utilizadores de teste (o perfil exige nome).
- Neste Windows, um heredoc no Git Bash corta as barras invertidas ao meio. Guiões com expressões regulares escrevem-se num ficheiro, não num heredoc.

## O que já foi alterado

Por ordem, no ramo `update/2026-12-06-entrega`:

| Commit | Conteúdo | Estado |
|---|---|---|
| `6ae21c4` | Entrega de 6 de dezembro: correções, Eventos VIP, Emissão direta | Em produção, no `main` |
| `3ed003e` | Emissão direta: telefone do cliente obrigatório e "PRÉVIA" | Em produção desde 8 de dezembro |
| `93350b1` | Carros, Fase A (parte 1) | No GitHub; substituído pelo commit seguinte |
| `a9ac331` | Carros, Fase 1 simplificada (CAR1-00 a CAR1-07) | Em produção desde 8 de dezembro |
| `fc56c3a` | Respostas do Ivandro de 8 de dezembro: "Pedir acesso", parceiros locais só para o administrador, etiquetas de serviço nas Finanças | Em produção desde 8 de dezembro |
| `80873a0` | Tarefa diária do lembrete dos parceiros locais (`deploy/systemd/weefly-local-partners.*`) | Instalada no servidor a 8 de dezembro |

**Publicação de 8 de dezembro:** cópia de segurança em `../backups/weefly-prod-2026-12-08-antes-cars-fase1.dump`, migração `0049` aplicada em produção, código publicado (o servidor está no ramo `update/2026-12-06-entrega`; a compilação anterior ficou em `.next.antes-cars`). Empresa de demonstração em produção: `carros-exemplo-cv` (fictícia, `is_test`, por isso não entra em `pro.weefly.africa/carros`), com 5 carros e fotos de exemplo, em `https://carros-exemplo-cv.weefly.africa/carros`. Ainda sem utilizador: o convite faz-se no Admin.

O que o `a9ac331` trouxe:

- **Migração** `supabase/migrations/0049_cars_fase1.sql`: tabelas `local_partner_requests`, `local_partner_documents`, `local_partner_log`, `car_shops`, `car_vehicles`, `car_vehicle_photos`, `car_vehicle_documents`, `car_storefronts`; vista `car_public`; dois buckets; campo `partners.is_test`. Aplicada na base local e, a 8 de dezembro, em produção.
- **Código novo:** `src/lib/cars/`, `src/actions/cars.ts`, `src/actions/local-partners.ts`, `src/components/cars/`, `src/lib/emails/local-partners.ts`, páginas em `src/app/(dashboard)/agente/carros`, `src/app/(dashboard)/agente/parceiros-locais`, `src/app/(dashboard)/gestao/parceiros-locais`, `src/app/montra`, `src/app/carros`, e a rota `src/app/api/cron/local-partners`.
- **Ficheiros existentes alterados:** `src/middleware.ts`, `src/lib/pro-account.ts`, `src/components/dashboard/sidebar.tsx`, `src/components/dashboard/dashboard-shell.tsx`, `src/app/(dashboard)/layout.tsx`, `src/app/layout.tsx`, `src/app/(bo)/admin/price-checker/layout.tsx`, `scripts/check-migrations.mjs`, `src/i18n/bo/parts/cars.{pt,en,fr}.json`.
- **Retirado:** todo o código da Fase A (`src/app/backoffice`, as migrações `0049_cars_companies.sql` e `0050_cars_fleet.sql`, e os ficheiros antigos de `src/lib/cars`, `src/actions` e `src/components/cars`).
- **Teste:** `supabase/tests/test_cars_fase1.sql` (25 verificações, a passar na base local).

Como funciona o Carros, em resumo: uma empresa de carros é uma linha em `partners` com `cars` em `agent_menus`. O agente de país cria um pedido de parceiro local; o Admin WeeFly aprova, recusa ou pede mais dados. Um carro só é público com 3 fotos, preço por dia, seguro e inspeção válidos e estado Disponível (regra na vista `car_public`). Na WeeFly Global, e em qualquer empresa sem o serviço aberto, o menu Carros aparece com "Pedir acesso".

Documentos fora do repositório, em `C:\Users\fapir\Downloads`: `WeeFly_Relatorio_Cars_Fase1_7Dez2026.md` (uma linha por ID e os testes de fecho) e três tutoriais em PDF (Eventos VIP, Emissão direta, Carros Fase 1).

## Desenho novo das páginas públicas de Carros e de Eventos (em produção desde 9 de dezembro)

Duas propostas em HTML (`C:\Users\fapir\Downloads\WeeFly_Pro_Carros_Proposta.html` e `WeeFly_Eventos_Proposta.html`) foram levadas para a aplicação. **Publicado a 9 de dezembro por ordem do Fábio** (commit `ddc7f7b`): cópia de segurança `backups/prod-public-2026-12-09-antes-0050.dump`, migração `0050` aplicada em produção, compilação e `pm2 reload` no servidor; a compilação anterior ficou em `.next.antes-desenho-9dez`. Depois da publicação responderam com 200 e com o desenho novo: a montra e a página de um carro em `carros-exemplo-cv.weefly.africa`, `/carros` no Pro e a página do evento de exemplo. Em produção não foi testado nada com sessão iniciada (carregar cartaz e galeria só foi testado no ambiente local). As escolhas abaixo ficam para o Ivandro confirmar.

- **Carros** (sem alteração à base de dados): `src/components/cars/public.tsx` e `contact.tsx` reescritos, `src/app/montra/page.tsx`, `src/app/carros/page.tsx` e `src/app/carros/[id]/page.tsx` ajustados, textos novos em `cars.{pt,en,fr}.json`. Barra branca, capa com a fotografia da montra e os filtros por cima, cartões com etiqueta de categoria e "Ver detalhes", contagem, "Limpar filtros" e ordem por preço (`?ordem=desc`), tudo sem JavaScript. A página do carro mantém-se (a proposta usava uma janela) e o botão do WhatsApp deixa de abrir com as datas trocadas. A cor da empresa fica só no botão "Filtrar".
- **Eventos** (com migração): `supabase/migrations/0050_events_media.sql` acrescenta `events.cover_wide`, `events.poster_url`, `events.programme` e a tabela `event_photos`. Aplicada na base local e, a 9 de dezembro, em produção. Ações novas em `src/actions/events.ts` (`saveEventPoster`, `addEventPhoto`, `saveEventPhoto`, `moveEventPhoto`, `deleteEventPhoto`; a capa passa a guardar também a versão larga), formulários `PosterForm` e `GalleryForm` e o campo Programação no back-office, `src/components/events/public-media.tsx` (janelas do cartaz e da galeria) e a página `src/app/eventos/[slug]/page.tsx` refeita: capa em ecrã inteiro, factos, "Ver cartaz / bilhetes / galeria", galeria, "Sobre o evento", programação, acessos e entradas ao lado. Textos novos em `events.{pt,en,fr}.json` e nos quatro dicionários públicos.
- **O que não veio da proposta:** o "Editar exemplo" na página pública (a edição é no back-office), o cartaz de demonstração quando não há cartaz (o botão simplesmente não aparece), as fotografias da Wikimedia e o título "Alugue um carro na Praia" (ficou "Alugue o seu carro", com as regiões das lojas na etiqueta, para servir qualquer empresa). O "Resumo para a capa" da proposta é o campo "Cartaz" (artistas) que já existia.
- **Testes:** `teste-local/shots/prop1.mjs` (capturas em `out/prop`). As capas carregadas antes da `0050` não têm versão larga: a página usa a de 1200 px até alguém voltar a carregar a capa.

## Regras de botões e menu (10 de dezembro, por commitar e por publicar)

Especificação do Ivandro: `C:\Users\fapir\Downloads\WeeFly Backoffice design rules buttons and menu v1.0.md` (IDs `DS-01` a `DS-11`, decisões `DS-Q1` a `DS-Q5`).

- **Tokens:** em `src/app/globals.css` (`--wf-orange`, `--wf-navy`, `--btn-height`…). O laranja oficial é `#EF5129`; `#EE5128` já não existe no código. Não escrever valores hexadecimais em componentes.
- **Botões:** `src/components/ui/button.tsx` usa as classes `.wf-btn` e `.wf-btn--primary|secondary|tertiary|danger|danger-solid`. Variantes: `default` (primário), `outline` e `secondary` (secundário), `ghost` (terciário), `destructive` (contorno), `destructiveSolid` (só na confirmação). `loading` e `loadingLabel` dão o estado "a carregar". Um link ou botão sem o componente usa `className="wf-btn wf-btn--primary"`.
- **Regra de uso:** um primário por ecrã; numa lista o botão da linha é secundário (`teste-local/shots/ds2.mjs` conta os primários por ecrã).
- **Menu:** o item ativo não tem laranja, no menu claro e no escuro (`src/components/dashboard/sidebar.tsx`).
- **Concierge (ecrãs escuros, `src/styles/bo-pc.css`):** só cores, foco e "a carregar". O secundário continua escuro e compacto até o Ivandro decidir.
- **Emissão em duplicado (DS-Q3):** `boIssueTickets` grava com a condição `issued_at is null` e devolve "já foi emitido" se outra emissão chegou primeiro. A Emissão direta já estava protegida na função `direct_issue_emit`.
- **Falta:** confirmação em todas as ações destrutivas, "a carregar" nos restantes botões que escrevem, revisão de legendas e de botões desativados, e o laranja que resta em elementos que não são botões. As decisões pendentes estão no relato de 10 de dezembro.

## Carros Fase 2 (especificação recebida a 9 de dezembro, nada construído)

`C:\Users\fapir\Downloads\WeeFly_Pro_Cars_Fase2_Aluguer_Fabio.md` (IDs `CAR2-01` a `CAR2-08`). O primeiro passo é responder à secção 0 e criar com o Ivandro a primeira empresa real. A partir do passo 1 é obrigatória uma base de dados de testes online, que ainda não existe. O pagamento é por Vinti4 (SISP); as credenciais ficam só nas variáveis de ambiente do servidor. O Fornecedor não se constrói.

## O que falta

À espera de decisão do Fábio ou do Ivandro:

- Ivandro: confirmar as escolhas do desenho novo (secção acima): título da montra, cor da empresa só no botão "Filtrar", página do carro em vez de janela, "Resumo para a capa" no campo "Cartaz", telefones do levantamento fora da página pública.
- Voltar a carregar a capa do evento de exemplo para ganhar a versão larga, e carregar cartaz e galeria (faz-se no back-office, em produção, por quem gere o evento).

- Convidar o Ivandro para a empresa `carros-exemplo-cv` (um Admin WeeFly, em Gestão → Utilizadores): só assim se confirma o email de convite em produção.
- Ivandro: se "Pedir acesso" deve passar a ser um pedido registado na plataforma, e se quer etiquetas de serviço noutros menus além das Finanças.
- O ficheiro apagado `src/app/(onboarding)/criar-empresa/layout.tsx`: apagar de vez ou repor.

Trabalho por fazer:

- Os testes de fecho com sessão iniciada não foram repetidos em produção (não há contas de teste lá); em produção foram vistas as páginas públicas.
- Confirmar os emails do Carros (convite, decisões, lembrete): não foram verificados porque o ambiente local não envia email.
- Domínio próprio da montra: existe só o campo `car_storefronts.custom_domain`.
- Os ecrãs do Concierge para Eventos VIP (proposta, pagamento, emissão) não foram testados no browser.
- Dois defeitos antigos por investigar: aviso de hidratação no componente `PhoneField`, e "Origem do contacto —" na página de resultado da Emissão direta.

## Ficheiros ainda em aberto

- `src/app/(onboarding)/criar-empresa/layout.tsx`: aparece como apagado e não entrou em nenhum commit. Não lhe tocar até haver decisão.
- `AGENTS.md` (este ficheiro): alterado e sem commit.
- Os ficheiros do Carros listados acima podem voltar a mudar com as respostas do Ivandro, sobretudo `src/lib/pro-account.ts`, `src/middleware.ts`, `src/lib/cars/access.ts` e `src/components/dashboard/sidebar.tsx`. Antes de mexer neles, confirmar com o Fábio para não haver duas pessoas no mesmo ficheiro.

- As alterações das regras de botões e menu (cerca de 40 ficheiros, secção própria acima): sem commit, à espera do Fábio.

## Pessoas e como se decide

- **Fábio:** programador, dono deste repositório. É quem pede commit, push e publicação.
- **Ivandro:** dono do produto. Escreve as especificações (um ID por requisito, por exemplo `CAR1-04`, `EMD-03`, `C-05`) e os testes de fecho. Quer um relatório com **uma linha por ID** em cada entrega.
- **Dominik:** o Admin WeeFly (WeeFly Global). É quem aprova parceiros e contas.
- Fala-se em português de Portugal. Os relatórios para o Ivandro são diretos, com o que passou, o que não foi verificado e as decisões por confirmar.

## Modelo de acesso (o essencial)

- `partners`: uma linha por empresa. Campos que importam: `is_operator` (a WeeFly Global), `sell_enabled`, `sell_mode`, `channels`, `agent_menus` (produtos: `flights`, `cars`, `houses`, `experiences`, `food`), `country`, `status`, `is_test`.
- `bo_allowlist`: quem entra no backoffice (`role_id`, `partner_id`, `cross_partner`, `agent_menus` por pessoa, `direct_issue`). Papéis em `access_roles` (por exemplo `weefly_admin`, `partner_admin`, `partner_agent`, `secretary`).
- `pro_accounts`: o estado de cada conta (pendente, aprovada).
- Funções na base de dados: `is_bo_allowed()`, `current_partner_id()`, `is_cross_partner()`, `car_can_manage(partner)`.
- No código, em `src/lib/pro-account.ts`: `getProAccount()`, `agentMenuState()` (escondido, "Pedir acesso", "Brevemente" ou aberto), `visibleAgentMenus()`, `moduleState()`. Um parceiro precisa de `sell_enabled` para abrir a área de agente; sem isso é enviado para `/modulo`.
- **Padrão de segurança:** as sessões só leem (RLS só com `select`). Todas as escritas passam por server actions com o cliente de service role, depois de verificar quem é a pessoa. Os testes SQL confirmam que uma sessão não escreve.
- Em produção (consulta só de leitura, 7 de dezembro): `weefly` (operador, os cinco menus, Cabo Verde), `empresateste1`, `alo` (Cabo Verde) e `mz` (Moçambique), estes três só com Passagens.

## Decisões de desenho do Carros (Fase 1)

- Uma empresa de carros não tem tabela própria: é uma linha em `partners` com `cars` em `agent_menus`. Regra D-4 da especificação: só tabelas novas e um campo novo por empresa (`is_test`).
- "Agente de país" = empresa que vende, não é o operador e não é ela própria um parceiro local (`localPartnerRegistrar()` em `src/lib/cars/access.ts`). Só o administrador da empresa (perfil que gere utilizadores) vê e usa "Parceiros locais".
- **Respostas do Ivandro de 8 de dezembro:** um serviço já construído (Passagens, Carros) que não está aberto para a empresa aparece no menu com "Pedir acesso" e abre uma página que explica como pedir (`src/components/dashboard/service-access-request.tsx`; o administrador tem um botão de email para `info@weefly.africa`). O Concierge de uma empresa sem Passagens redireciona para `/agente/passagens` em vez de 404. A montra fica em `/carros`. A empresa vê o backoffice completo. As Finanças têm uma etiqueta por serviço no topo (`?service=cars`); só o Concierge tem movimentos, os Carros da Fase 1 não têm reservas.
- Aprovar um pedido chama o `createPartner()` que já existia, com `sellEnabled` ligado, `sellMode` `reseller`, sem canais, os produtos escolhidos e o responsável como primeiro administrador (convite pelo mecanismo existente).
- A vista `car_public` compara a validade dos documentos com a data do dia, por isso um carro com seguro ou inspeção caducados sai das montras sem nenhuma tarefa a correr. Só a service role lê a vista.
- Endereços: num endereço de empresa, `/carros` e `/carros/<id>` são reescritos pelo middleware para `/montra…`; numa empresa só de carros, `/` também. `/montra` aberto diretamente responde 404. No endereço Pro, `/carros` é a lista de todas as empresas (carros "Na WeeFly", sem empresas de teste).
- Língua das páginas públicas: `?lang=xx` grava o cookie e redireciona para o mesmo endereço sem o parâmetro.
- WhatsApp da montra: guardado com indicativo do país (formato `+` e 8 a 15 algarismos); o link é `wa.me/<número>`. No `/carros` a mensagem leva a referência do carro (`WFC-` e seis caracteres do identificador).
- Todas as páginas continuam com `noindex` (regra SEO-03 do site).
- Os textos do Carros estão em `src/i18n/bo/parts/cars.{pt,en,fr}.json`, com as chaves `bo.cars.*` e `bo.localPartners.*`. As três línguas têm de ter as mesmas chaves.

## Publicação (só com ordem do Fábio)

O servidor e o processo estão descritos em `docs/deploy-ec2.md` e `WeeFly_Migracao_AWS_Runbook.md`, neste repositório. Em resumo:

1. Cópia de segurança: `pg_dump -Fc -n public` para a pasta `backups` (ao lado do repositório).
2. Migrações: SQL simples em `supabase/migrations/NNNN_*.sql`, aplicadas à mão com `psql -f`, **antes** de publicar o código. Texto com acentos passa-se por ficheiro UTF-8, não em linha.
3. No servidor (EC2, utilizador `ubuntu`, aplicação em `/var/www/concierge`, processo PM2 `weefly-concierge`, nunca com `sudo pm2`): `git fetch` e checkout, `npm run build`, `pm2 reload weefly-concierge --update-env`, `pm2 save`.
4. Verificações com `curl` no servidor precisam do cabeçalho `Host: pro.weefly.africa`.

5. **Subdomínio novo de uma empresa** (confirmado no servidor a 8 de dezembro; o DNS e o NGINX já aceitam qualquer `<empresa>.weefly.africa`, só falta o certificado; comando: `sudo certbot certonly --webroot -w /var/www/letsencrypt --cert-name weefly-pro --expand -n -d …` com todos os nomes, e depois `sudo systemctl reload nginx`; hoje o certificado cobre `pro`, `alo`, `mz` e `carros-exemplo-cv`; `empresateste1` não está lá): o certificado não é wildcard. Cada `<empresa>.weefly.africa` novo obriga a reemitir o certificado `weefly-pro` com o `certbot`, listando **todos** os nomes já existentes mais o novo. Sem isso, a montra de uma empresa de carros nova não abre em HTTPS. A configuração do NGINX em uso é `/etc/nginx/sites-available/weefly-pro.conf`, não a de `deploy/nginx` do repositório. O DNS de `weefly.africa` está na GoDaddy, gerido por terceiros; o domínio raiz está noutro servidor.

A chave SSH e as credenciais ficam com o Fábio. Consultas a produção, quando forem mesmo precisas, só de leitura (transação com `default_transaction_read_only=on`).

## Git neste computador

- Não há identidade global do git: os commits levam `-c user.name` e `-c user.email` iguais aos do commit anterior.
- Mensagens de commit em português, com os IDs dos requisitos.
- O git avisa "LF will be replaced by CRLF" em quase todos os ficheiros; é ruído.

## Documentos de referência

Em `C:\Users\fapir\Downloads`:

- Especificações do Ivandro: `WeeFly_Entrega_Fabio_6Dez2026.md` (entrega de 6 de dezembro), `WeeFly_Eventos_VIP_Fabio.md`, `WeeFly_Updates_Correcoes_Fabio.md`, `WeeFly_VIP_Fechar_Fabio.md`, `WeeFly_Para_Fazer_Agora_Fabio.md`, `WeeFly_Pro_Cars_Briefing_v1.md` (o briefing antigo do Carros).
- A especificação "WeeFly Pro Cars · Fase 1 simplificada", que substitui a Fase A, está em `C:\Users\fapir\.claude\uploads\6fe7f512-515d-45db-a82f-d7622baf1e07\20972088-WeeFly_Pro_Cars_Fase1_Simplificada_Fabio.md`.
- Relatórios: `WeeFly_Relatorio_Entrega_6Dez2026.md` (uma linha por ID da entrega de 6 de dezembro), `WeeFly_Relatorio_7Dez2026.md`, `WeeFly_Relatorio_Cars_Fase1_7Dez2026.md`.
- Tutoriais: `WeeFly_Tutorial_Eventos_VIP.pdf`, `WeeFly_Tutorial_Emissao_Direta.pdf`, `WeeFly_Tutorial_Carros_Fase1.pdf`. O `WeeFly_Tutorial_Carros.pdf` descreve a Fase A e já não vale.

No repositório: `docs/` (estado e publicações anteriores), `IMPLEMENTACAO.md`, `README.md`.

No ambiente de testes:

- `teste-local/shots/out/f1`: as capturas dos testes do Carros; `out/emd` e `out/evt`: as da Emissão direta e dos Eventos VIP.
- `teste-local/shots/tutorial-*.json`: o texto de cada tutorial. Para refazer um PDF: `node tutorial.mjs <ficheiro.json> <saida.pdf>`.
- `teste-local/shots/look.mjs`: abre um endereço (com ou sem login) e lista botões, links e campos; serve para aprender um ecrã antes de escrever um guião.
- `teste-local/cars-fase-a-antigo`: cópia do código da Fase A, só para consulta.
- `teste-local/public-schema.sql`, `auth-triggers.sql`, `storage.sql`, `access-roles.sql`, `seed-users.sql`: o que foi carregado para montar a base local (não foi construída pela cadeia de migrações).

## O que foi verificado e o que não foi

- **Emissão direta:** testada no browser local. Sem permissão não há menu e o endereço dá 404; formulário vazio lista os problemas; pré-visualização com "PRÉVIA"; emissão cria o pedido e o bilhete em PDF.
- **Eventos VIP:** criar, publicar, página pública, pedido do cliente, entrada com QR e balcão de levantamento testados no browser. A passagem do caso a pago e a emitido foi feita por SQL na base local, não pelos ecrãs do Concierge.
- **Carros Fase 1:** testes de fecho 0a a 0e e 1 a 11 no browser, mais o teste SQL. Emails por confirmar.
- Em páginas públicas aparece, só em modo de desenvolvimento, um aviso de hidratação que vem do componente de telefone (`src/components/ui/phone-field.tsx`). Já existia.

## Armadilhas conhecidas

- Depois de apagar páginas, `npx tsc` queixa-se de ficheiros em `.next/types`: apagar essa pasta.
- O Node não resolve `*.localhost`: num guião de browser, descarregar ficheiros faz-se dentro da página (`page.evaluate` com `fetch`), não com pedidos feitos pelo Node.
- O Playwright `setChecked` falha em caixas cujo estado só muda depois de uma server action: usar `click` e esperar.
- Antes de uma captura, esperar cerca de 2,6 segundos: o ecrã de carregamento cobre a página.
- Em `booking_cases` a coluna do estado chama-se `stage`.
- O teste `supabase/tests/run.sh` do projeto precisa de Docker; os passos dele são SQL simples.

## Relatório diário

O Fábio tem reunião todos os dias às 11h e o Pixel resume-lhe o que foi feito na véspera. Para isso, quem trabalhar neste projeto deixa um relato no fim de cada bloco de trabalho:

- Ficheiro: `C:\Users\fapir\Documents\Backup-Completo-FINAL\Backup-Windows-antigo\Projects\Projects\_relatorios\<AAAA-MM-DD>\notas\weefly.md` (acrescentar ao fim, nunca apagar).
- Formato e regras: `C:\Users\fapir\Documents\Backup-Completo-FINAL\Backup-Windows-antigo\Projects\Projects\_relatorios\LEIA-ME.md`.
- Sem passwords, tokens nem valores de `.env`.

Se o trabalho do dia deixar este `AGENTS.md` desatualizado, atualizá-lo também.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
