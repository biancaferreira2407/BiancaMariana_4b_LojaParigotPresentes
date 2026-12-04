-- =====================================================================
-- MIGRAÇÃO — CANCELAMENTO/ESTORNO/ENTREGA DE PEDIDOS + CONFIRMAÇÃO DE CADASTRO POR E-MAIL
-- =====================================================================
-- ATENÇÃO: este script é OPCIONAL. O servidor (backend/server.js) já cria
-- tudo isto sozinho ao iniciar. Use-o só se preferir aplicar à mão.
-- Pode ser executado mais de uma vez sem causar erro.
-- =====================================================================

BEGIN;

ALTER TABLE pedido
    ADD COLUMN IF NOT EXISTS entregue_em TIMESTAMP,
    ADD COLUMN IF NOT EXISTS confirmacao_entrega VARCHAR(20),
    ADD COLUMN IF NOT EXISTS confirmacao_entrega_em TIMESTAMP,
    ADD COLUMN IF NOT EXISTS cancelamento_status VARCHAR(30),
    ADD COLUMN IF NOT EXISTS cancelamento_origem VARCHAR(10),
    ADD COLUMN IF NOT EXISTS cancelamento_motivo VARCHAR(250),
    ADD COLUMN IF NOT EXISTS cancelamento_solicitado_em TIMESTAMP,
    ADD COLUMN IF NOT EXISTS cancelamento_resposta_em TIMESTAMP,
    ADD COLUMN IF NOT EXISTS estorno_status VARCHAR(30),
    ADD COLUMN IF NOT EXISTS estorno_prazo TIMESTAMP,
    ADD COLUMN IF NOT EXISTS estorno_realizado_em TIMESTAMP,
    ADD COLUMN IF NOT EXISTS estorno_confirmado_em TIMESTAMP;

CREATE TABLE IF NOT EXISTS cadastro_pendente (
    email VARCHAR(75) PRIMARY KEY,
    cpf VARCHAR(20) NOT NULL,
    dados JSONB NOT NULL,
    codigo_hash VARCHAR(64) NOT NULL,
    expira_em TIMESTAMP NOT NULL,
    tentativas INTEGER NOT NULL DEFAULT 0,
    ultimo_envio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Histórico de estoque: libera o tipo 'cancelamento' (só se a tabela de estoque já existir).
ALTER TABLE movimentacao_estoque DROP CONSTRAINT IF EXISTS movimentacao_estoque_tipo_check;
ALTER TABLE movimentacao_estoque ADD CONSTRAINT movimentacao_estoque_tipo_check
    CHECK (tipo IN ('entrada','saida','ajuste','venda','devolucao','cadastro','cancelamento'));

COMMIT;
