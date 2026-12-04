-- =====================================================================
-- MIGRAÇÃO — PROMOÇÕES
-- =====================================================================
-- OPCIONAL: o servidor já cria isto ao iniciar. Pode ser executado mais de uma vez.
BEGIN;

CREATE TABLE IF NOT EXISTS promocao (
    id_promocao INTEGER PRIMARY KEY,
    nome_promocao VARCHAR(60) NOT NULL,
    descricao_promocao VARCHAR(200),
    desconto_percentual NUMERIC(5,2) NOT NULL CHECK (desconto_percentual > 0 AND desconto_percentual <= 90),
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT ck_promocao_periodo CHECK (data_fim >= data_inicio)
);
CREATE TABLE IF NOT EXISTS promocao_produto (
    id_promocao INTEGER NOT NULL REFERENCES promocao(id_promocao) ON DELETE CASCADE,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    PRIMARY KEY (id_promocao, id_produto)
);
CREATE INDEX IF NOT EXISTS idx_promocao_produto_produto ON promocao_produto (id_produto);

-- Módulo "promocoes" no menu do admin; cargos que gerenciam categorias passam a gerenciar promoções.
INSERT INTO tabelas_card_menu (id_tabela, nome_tabela)
SELECT COALESCE(MAX(id_tabela), 0) + 1, 'promocoes' FROM tabelas_card_menu
WHERE NOT EXISTS (SELECT 1 FROM tabelas_card_menu WHERE nome_tabela = 'promocoes');

INSERT INTO cargo_has_tabela (id_cargo, id_tabela)
SELECT ct.id_cargo, (SELECT id_tabela FROM tabelas_card_menu WHERE nome_tabela = 'promocoes')
  FROM cargo_has_tabela ct JOIN tabelas_card_menu t ON t.id_tabela = ct.id_tabela AND t.nome_tabela = 'categorias'
ON CONFLICT DO NOTHING;

COMMIT;
