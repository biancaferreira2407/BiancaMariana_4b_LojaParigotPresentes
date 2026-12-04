-- =====================================================================
-- MIGRAÇÃO — CONTROLE DE ESTOQUE (para bancos já em uso)
-- =====================================================================
-- ATENÇÃO: este script é OPCIONAL. O servidor (backend/server.js) já cria
-- tudo isto sozinho ao iniciar. Use-o apenas se preferir aplicar à mão.
-- Pode ser executado mais de uma vez sem causar erro.
-- =====================================================================

BEGIN;

ALTER TABLE produto ADD COLUMN IF NOT EXISTS estoque_minimo_produto INTEGER NOT NULL DEFAULT 5;

CREATE TABLE IF NOT EXISTS movimentacao_estoque (
    id_movimentacao BIGSERIAL PRIMARY KEY,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('entrada','saida','ajuste','venda','devolucao','cadastro','cancelamento')),
    quantidade INTEGER NOT NULL,
    estoque_anterior INTEGER NOT NULL,
    estoque_posterior INTEGER NOT NULL,
    motivo VARCHAR(250),
    cpf_pessoa VARCHAR(20),
    id_pedido INTEGER,
    data_hora TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_mov_estoque_produto ON movimentacao_estoque (id_produto, data_hora DESC);
CREATE INDEX IF NOT EXISTS idx_mov_estoque_data ON movimentacao_estoque (data_hora DESC);

-- Módulo "estoque" no menu/permissões e liberação para quem já acessa "produtos".
INSERT INTO tabelas_card_menu (id_tabela, nome_tabela)
SELECT COALESCE(MAX(id_tabela), 0) + 1, 'estoque' FROM tabelas_card_menu
HAVING NOT EXISTS (SELECT 1 FROM tabelas_card_menu WHERE nome_tabela = 'estoque');

INSERT INTO cargo_has_tabela (id_cargo, id_tabela)
SELECT ct.id_cargo, (SELECT id_tabela FROM tabelas_card_menu WHERE nome_tabela = 'estoque')
FROM cargo_has_tabela ct
JOIN tabelas_card_menu t ON t.id_tabela = ct.id_tabela
WHERE t.nome_tabela = 'produtos'
ON CONFLICT DO NOTHING;

COMMIT;
