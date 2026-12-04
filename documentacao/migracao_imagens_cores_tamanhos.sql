-- =====================================================================
-- MIGRAÇÃO — VÁRIAS IMAGENS, CORES E TAMANHOS POR PRODUTO
-- =====================================================================
-- OPCIONAL: o servidor (backend/server.js) já cria estas tabelas ao iniciar e move as
-- imagens antigas (imagens/<id>.jpeg) para imagens/<id>/<id_imagem>.jpeg sozinho.
-- Este script serve só para quem prefere aplicar à mão (a movimentação dos ARQUIVOS é feita pelo servidor).
-- Pode ser executado mais de uma vez.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS imagens (
    id_imagem SERIAL PRIMARY KEY,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    extensao VARCHAR(5) NOT NULL DEFAULT 'jpeg',
    ordem INTEGER NOT NULL DEFAULT 0,
    criada_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_imagens_produto ON imagens (id_produto, ordem);

CREATE TABLE IF NOT EXISTS cor (id_cor SERIAL PRIMARY KEY, nome_cor VARCHAR(30) NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ux_cor_nome ON cor (LOWER(nome_cor));
CREATE TABLE IF NOT EXISTS tamanho (id_tamanho SERIAL PRIMARY KEY, nome_tamanho VARCHAR(30) NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ux_tamanho_nome ON tamanho (LOWER(nome_tamanho));

CREATE TABLE IF NOT EXISTS produto_cor (
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    id_cor INTEGER NOT NULL REFERENCES cor(id_cor),
    ordem INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (id_produto, id_cor)
);
CREATE TABLE IF NOT EXISTS produto_tamanho (
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    id_tamanho INTEGER NOT NULL REFERENCES tamanho(id_tamanho),
    ordem INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (id_produto, id_tamanho)
);

-- Cor e tamanho escolhidos ficam gravados no item do pedido.
ALTER TABLE pedido_has_produto ADD COLUMN IF NOT EXISTS cor VARCHAR(30);
ALTER TABLE pedido_has_produto ADD COLUMN IF NOT EXISTS tamanho VARCHAR(30);

-- Foto da categoria: imagens/imagensCategoria/<id_categoria>.<extensao> (guarda só a extensão).
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS imagem_extensao VARCHAR(5);

COMMIT;
