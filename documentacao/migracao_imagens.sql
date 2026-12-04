-- =====================================================================
-- MIGRAÇÃO — VÁRIAS IMAGENS POR PRODUTO + FOTO DA CATEGORIA
-- =====================================================================
-- OPCIONAL: o servidor já cria isto ao iniciar e organiza os arquivos em
-- imagens/imagensProdutos/<id_produto>/ e imagens/imagensCategoria/. Pode ser executado mais de uma vez.
BEGIN;
CREATE TABLE IF NOT EXISTS imagens (
    id_imagem SERIAL PRIMARY KEY,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    extensao VARCHAR(5) NOT NULL DEFAULT 'jpeg',
    ordem INTEGER NOT NULL DEFAULT 0,
    criada_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_imagens_produto ON imagens (id_produto, ordem);
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS imagem_extensao VARCHAR(5);
COMMIT;
