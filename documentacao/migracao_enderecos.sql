-- =====================================================================
-- MIGRAÇÃO — ENDEREÇOS EM TABELA PRÓPRIA + FRETE POR CIDADE
-- =====================================================================
-- ATENÇÃO: este script é OPCIONAL. O servidor (backend/server.js) já cria as tabelas
-- e copia os endereços antigos sozinho ao iniciar. Use-o só se preferir aplicar à mão.
-- Pode ser executado mais de uma vez sem causar erro.
--
-- O que muda:
--   * pessoa deixa de ter cep_pessoa/endereco_pessoa; cada pessoa pode ter vários endereços (tabela endereco);
--   * as entregas podem ser para qualquer cidade do Brasil (antes só Campo Mourão);
--   * frete: Campo Mourão = R$ 6,00 fixo (no código); outras cidades = calculado e guardado em frete_localidade.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS endereco (
    id_endereco SERIAL PRIMARY KEY,
    pessoa_cpf_pessoa VARCHAR(20) NOT NULL REFERENCES pessoa(cpf_pessoa) ON DELETE CASCADE,
    cep CHAR(8) NOT NULL CHECK (cep ~ '^[0-9]{8}$'),
    rua VARCHAR(120) NOT NULL,
    numero VARCHAR(10) NOT NULL,
    complemento VARCHAR(60),
    bairro VARCHAR(80) NOT NULL,
    cidade VARCHAR(80) NOT NULL,
    estado CHAR(2) NOT NULL,
    codigo_ibge VARCHAR(7),
    criado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_endereco_pessoa ON endereco (pessoa_cpf_pessoa);

CREATE TABLE IF NOT EXISTS frete_localidade (
    codigo_ibge VARCHAR(7) PRIMARY KEY,
    cidade VARCHAR(80) NOT NULL,
    estado CHAR(2) NOT NULL,
    distancia_km NUMERIC(8,1) NOT NULL,
    origem_distancia VARCHAR(20) NOT NULL,
    valor_frete NUMERIC(10,2) NOT NULL,
    calculado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Copia o endereço antigo de cada pessoa (só roda se as colunas antigas ainda existirem).
-- Antes só havia endereços de Campo Mourão - PR. Texto antigo: "Rua X, 123 - Bairro, Campo Mourão/PR".
-- Se o texto não seguir esse formato, ele vai inteiro para a rua e o número fica "S/N".
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pessoa' AND column_name = 'cep_pessoa')
       AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pessoa' AND column_name = 'endereco_pessoa') THEN
        INSERT INTO endereco (pessoa_cpf_pessoa, cep, rua, numero, bairro, cidade, estado, codigo_ibge)
        SELECT p.cpf_pessoa, p.cep_pessoa,
               LEFT(COALESCE(x.m[1], p.endereco_pessoa, 'Endereço antigo'), 120),
               LEFT(COALESCE(x.m[2], 'S/N'), 10),
               LEFT(COALESCE(NULLIF(x.m[3], ''), 'Não informado'), 80),
               'Campo Mourão', 'PR', '4104303'
          FROM pessoa p
         CROSS JOIN LATERAL (SELECT regexp_match(p.endereco_pessoa, '^(.*?),\s*([^,\s-]+)\s*-\s*(.*?),\s*(.+)/([A-Za-z]{2})$') AS m) x
         WHERE p.cep_pessoa ~ '^[0-9]{8}$'
           AND NOT EXISTS (SELECT 1 FROM endereco e WHERE e.pessoa_cpf_pessoa = p.cpf_pessoa);
    END IF;
END $$;

-- Depois de conferir os endereços copiados, as colunas antigas podem ser removidas (opcional):
-- ALTER TABLE pessoa DROP COLUMN IF EXISTS cep_pessoa, DROP COLUMN IF EXISTS endereco_pessoa;

COMMIT;
