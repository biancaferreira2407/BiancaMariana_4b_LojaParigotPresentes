-- =====================================================================
-- REMOVER CORES E TAMANHOS (recurso retirado do sistema)
-- =====================================================================
-- Só é necessário se você já rodou a versão com cores/tamanhos. O sistema não usa mais estas tabelas/colunas.
-- ATENÇÃO: apaga as cores/tamanhos cadastrados e o que ficou gravado nos itens de pedidos antigos.
BEGIN;
DROP TABLE IF EXISTS produto_tamanho;
DROP TABLE IF EXISTS produto_cor;
DROP TABLE IF EXISTS tamanho;
DROP TABLE IF EXISTS cor;
ALTER TABLE pedido_has_produto DROP COLUMN IF EXISTS cor;
ALTER TABLE pedido_has_produto DROP COLUMN IF EXISTS tamanho;
COMMIT;
