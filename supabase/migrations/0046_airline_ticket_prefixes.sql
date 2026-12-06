-- ═══════════════════════════════════════════════════════════════════════════
-- WeeFly · P-04 (DATA-01) — o prefixo de 3 algarismos de cada companhia
-- ═══════════════════════════════════════════════════════════════════════════
--
-- A coluna `ticket_prefix` existe desde a 0040 mas ficou vazia: a emissão
-- usava a lista escrita no código (`lib/airlines-catalog`). Esta migração
-- preenche a base com os códigos de contabilidade IATA (dados públicos), para
-- o Admin os ver e poder corrigir em /gestao/companhias.
--
-- Só preenche o que está vazio: um prefixo já escrito no Admin não muda.
--
-- De fora, de propósito:
--   · FR (Ryanair), U2 (easyJet), VY (Vueling): low cost, não emitem bilhete
--     IATA de 13 algarismos. Com prefixo, a emissão recusava a referência da
--     reserva, que é o que estas companhias dão.
--   · AW (Africa World Airlines): não encontrei o código numa fonte pública
--     fiável. Fica por preencher à mão no Admin.

update public.airlines a
   set ticket_prefix = v.prefix,
       updated_at = now(),
       changed_by_email = 'migracao-0046'
  from (values
    ('AA','001'), ('AD','577'), ('AF','057'), ('AH','124'), ('AT','147'),
    ('BA','125'), ('BF','632'), ('DL','006'), ('DT','118'), ('EK','176'),
    ('ET','071'), ('G3','127'), ('HC','490'), ('IB','075'), ('KL','074'),
    ('KQ','706'), ('LA','045'), ('LH','220'), ('LX','724'), ('MS','077'),
    ('QR','157'), ('SK','117'), ('SN','082'), ('TK','235'), ('TP','047'),
    ('TU','199'), ('UA','016'), ('VR','696')
  ) as v(iata, prefix)
 where a.iata = v.iata
   and a.ticket_prefix is null;

notify pgrst, 'reload schema';
