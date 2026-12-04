-- =====================================================================
-- BANCO COMPLETO — PARIGOT PRESENTES (SCRIPT ÚNICO CONSOLIDADO)
-- =====================================================================
-- Reúne em um único arquivo:
--   * DW_proj_4B_2.sql                  (estrutura completa + dados iniciais)
--   * migracao_enderecos.sql            (tabelas endereco e frete_localidade; o CEP/endereço saiu da tabela pessoa)
--   * migracao_imagens.sql (tabela imagens e foto da categoria)
--   * migracao_promocoes.sql            (tabelas promocao e promocao_produto + módulo 'promocoes' no menu do admin)
--   * migracao_whatsapp_pedido_pronto   (validação ck_pessoa_telefone)
--   * migracao_permissoes_cargo.sql     (módulos e permissões iniciais)
--   * migracao_historico_comentarios    (auditoria e avaliações)
--   * migracao_completa_pedidos.sql     (Usuário 0, nome_destinatario e
--                                        codigo_verificacao na tabela pedido)
--
-- COMO USAR:
--   1) Crie o banco fora deste script (se ainda não existir):
--        CREATE DATABASE parigot_presentes;
--   2) Conecte-se ao banco criado e execute este arquivo inteiro.
--
-- ATENÇÃO: este script APAGA as tabelas listadas abaixo e recria tudo.
-- =====================================================================

BEGIN;

DROP TABLE IF EXISTS
    promocao_produto,
    promocao,
    imagens,
    frete_localidade,
    endereco,
    cadastro_pendente,
    movimentacao_estoque,
    historico_movimentacao,
    comentarios,
    notificacao_admin,
    devolucao_has_produto,
    pagamento_has_forma_pagamento,
    pedido_has_produto,
    cargo_has_tabela,
    pagamento,
    devolucoes,
    pedido,
    funcionario,
    cliente,
    produto,
    forma_pagamento,
    unidade_medida,
    categoria,
    pessoa,
    tabelas_card_menu,
    recuperacao_senha,
    cargo;

CREATE TABLE cargo (
    id_cargo INTEGER PRIMARY KEY,
    nome_cargo VARCHAR(45)
);

CREATE TABLE tabelas_card_menu (
    id_tabela INTEGER PRIMARY KEY,
    nome_tabela VARCHAR(30) NOT NULL
);

CREATE TABLE cargo_has_tabela (
    id_cargo INTEGER NOT NULL,
    id_tabela INTEGER NOT NULL,
    FOREIGN KEY (id_cargo) REFERENCES cargo(id_cargo),
    FOREIGN KEY (id_tabela) REFERENCES tabelas_card_menu(id_tabela),
    PRIMARY KEY (id_cargo, id_tabela)
);

CREATE TABLE pessoa (
    cpf_pessoa VARCHAR(20) NOT NULL PRIMARY KEY,
    nome_pessoa VARCHAR(60),
    data_nascimento_pessoa DATE,
    telefone_pessoa VARCHAR(20),
    senha_pessoa VARCHAR(50),
    email_pessoa VARCHAR(75),
    CONSTRAINT ck_pessoa_telefone CHECK (telefone_pessoa IS NULL OR telefone_pessoa ~ '^[1-9][1-9][0-9]{8,9}$')
);

CREATE UNIQUE INDEX ux_pessoa_email ON pessoa (LOWER(email_pessoa));

-- Endereços de entrega: uma pessoa pode ter vários, de qualquer cidade do Brasil.
-- Cidade, estado e código IBGE vêm do ViaCEP (o frete depende deles).
CREATE TABLE endereco (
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
CREATE INDEX idx_endereco_pessoa ON endereco (pessoa_cpf_pessoa);

-- Frete por cidade (fora de Campo Mourão): valor calculado uma vez por distância e reaproveitado.
-- Campo Mourão - PR tem taxa fixa de R$ 6,00 (definida no código, não nesta tabela).
CREATE TABLE frete_localidade (
    codigo_ibge VARCHAR(7) PRIMARY KEY,
    cidade VARCHAR(80) NOT NULL,
    estado CHAR(2) NOT NULL,
    distancia_km NUMERIC(8,1) NOT NULL,
    origem_distancia VARCHAR(20) NOT NULL,
    valor_frete NUMERIC(10,2) NOT NULL,
    calculado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cliente (
    pessoa_cpf_pessoa VARCHAR(20) NOT NULL PRIMARY KEY,
    renda_cliente DOUBLE PRECISION,
    data_cadastro_cliente DATE,
    FOREIGN KEY (pessoa_cpf_pessoa) REFERENCES pessoa(cpf_pessoa)
);

CREATE TABLE forma_pagamento (
    id_forma_pagamento INTEGER NOT NULL PRIMARY KEY,
    nome_forma_pagamento VARCHAR(100)
);

CREATE TABLE funcionario (
    pessoa_cpf_pessoa VARCHAR(20) NOT NULL PRIMARY KEY,
    salario_funcionario DOUBLE PRECISION,
    cargo_id_cargo INTEGER,
    porcentagem_comissao_funcionario DOUBLE PRECISION,
    FOREIGN KEY (pessoa_cpf_pessoa) REFERENCES pessoa(cpf_pessoa),
    FOREIGN KEY (cargo_id_cargo) REFERENCES cargo(id_cargo)
);

CREATE TABLE categoria (
    id_categoria INTEGER NOT NULL PRIMARY KEY,
    nome_categoria VARCHAR(30),
    imagem_extensao VARCHAR(5) -- foto: imagens/imagensCategoria/<id_categoria>.<extensao>
);

CREATE TABLE unidade_medida (
    id_unidade_medida VARCHAR(2) NOT NULL PRIMARY KEY,
    nome_unidade_medida VARCHAR(30)
);

CREATE TABLE produto (
    id_produto INTEGER NOT NULL PRIMARY KEY,
    nome_produto VARCHAR(45),
    quantidade_estoque_produto INTEGER,
    preco_unitario_produto DOUBLE PRECISION,
    id_unidade_medida VARCHAR(2),
    id_categoria INTEGER,
    estoque_minimo_produto INTEGER NOT NULL DEFAULT 5,
    FOREIGN KEY (id_unidade_medida) REFERENCES unidade_medida(id_unidade_medida),
    FOREIGN KEY (id_categoria) REFERENCES categoria(id_categoria)
);

CREATE TABLE pedido (
    id_pedido SERIAL PRIMARY KEY,
    data_pedido DATE,
    cliente_pessoa_cpf_pessoa VARCHAR(20),
    funcionario_pessoa_cpf_pessoa VARCHAR(20),
    entrega_ou_retirada VARCHAR(50),
    status_pedido VARCHAR(100),
    status_pagamento VARCHAR(100),
    endereco_entrega TEXT,
    nome_destinatario VARCHAR(120),
    codigo_verificacao VARCHAR(10),
    -- Confirmação de entrega pelo cliente (prazo de 24h depois de "Entregue")
    entregue_em TIMESTAMP,
    confirmacao_entrega VARCHAR(20),          -- 'recebido' | 'nao_recebido'
    confirmacao_entrega_em TIMESTAMP,
    -- Cancelamento (pelo cliente antes do pagamento ser confirmado, ou pedido pela loja e aceito pelo cliente)
    cancelamento_status VARCHAR(30),          -- 'aguardando_cliente' | 'cancelado' | 'recusado'
    cancelamento_origem VARCHAR(10),          -- 'cliente' | 'loja'
    cancelamento_motivo VARCHAR(250),
    cancelamento_solicitado_em TIMESTAMP,
    cancelamento_resposta_em TIMESTAMP,
    -- Estorno (loja tem 24h depois do aceite; cliente confirma o recebimento)
    estorno_status VARCHAR(30),               -- 'pendente' | 'aguardando_cliente' | 'confirmado' | 'nao_recebido'
    estorno_prazo TIMESTAMP,
    estorno_realizado_em TIMESTAMP,
    estorno_confirmado_em TIMESTAMP,
    FOREIGN KEY (cliente_pessoa_cpf_pessoa) REFERENCES cliente(pessoa_cpf_pessoa),
    FOREIGN KEY (funcionario_pessoa_cpf_pessoa) REFERENCES funcionario(pessoa_cpf_pessoa)
);

-- Imagens do produto: arquivos em imagens/imagensProdutos/<id_produto>/<id_imagem>.jpeg (o id da linha é o nome do arquivo).
-- A imagem de menor "ordem" é a principal (vitrine). O servidor também cria/migra estas tabelas ao iniciar.
CREATE TABLE imagens (
    id_imagem SERIAL PRIMARY KEY,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    extensao VARCHAR(5) NOT NULL DEFAULT 'jpeg',
    ordem INTEGER NOT NULL DEFAULT 0,
    criada_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_imagens_produto ON imagens (id_produto, ordem);

-- Promoções: desconto percentual em produtos por período (vale a de maior desconto se houver mais de uma).
CREATE TABLE promocao (
    id_promocao INTEGER PRIMARY KEY,
    nome_promocao VARCHAR(60) NOT NULL,
    descricao_promocao VARCHAR(200),
    desconto_percentual NUMERIC(5,2) NOT NULL CHECK (desconto_percentual > 0 AND desconto_percentual <= 90),
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    ativa BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT ck_promocao_periodo CHECK (data_fim >= data_inicio)
);
CREATE TABLE promocao_produto (
    id_promocao INTEGER NOT NULL REFERENCES promocao(id_promocao) ON DELETE CASCADE,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    PRIMARY KEY (id_promocao, id_produto)
);
CREATE INDEX idx_promocao_produto_produto ON promocao_produto (id_produto);

CREATE TABLE pedido_has_produto (
    produto_id_produto INTEGER NOT NULL,
    pedido_id_pedido INTEGER NOT NULL,
    embrulhar VARCHAR(20),
    quantidade INTEGER,
    preco_unitario DOUBLE PRECISION,
    FOREIGN KEY (pedido_id_pedido) REFERENCES pedido(id_pedido),
    FOREIGN KEY (produto_id_produto) REFERENCES produto(id_produto),
    PRIMARY KEY (produto_id_produto, pedido_id_pedido)
);

CREATE TABLE devolucoes (
    id_devolucao SERIAL PRIMARY KEY,
    pedido_id_pedido INTEGER NOT NULL UNIQUE,
    data_devolucao DATE,
    cliente_pessoa_cpf_pessoa VARCHAR(20),
    funcionario_pessoa_cpf_pessoa VARCHAR(20),
    motivo_devolucao VARCHAR(100),
    FOREIGN KEY (pedido_id_pedido) REFERENCES pedido(id_pedido),
    FOREIGN KEY (cliente_pessoa_cpf_pessoa) REFERENCES cliente(pessoa_cpf_pessoa),
    FOREIGN KEY (funcionario_pessoa_cpf_pessoa) REFERENCES funcionario(pessoa_cpf_pessoa)
);

CREATE TABLE devolucao_has_produto (
    devolucao_id_devolucao INTEGER NOT NULL,
    produto_id_produto INTEGER NOT NULL,
    quantidade INTEGER,
    preco_unitario DOUBLE PRECISION,
    FOREIGN KEY (devolucao_id_devolucao) REFERENCES devolucoes(id_devolucao),
    FOREIGN KEY (produto_id_produto) REFERENCES produto(id_produto),
    PRIMARY KEY (devolucao_id_devolucao, produto_id_produto)
);

CREATE TABLE pagamento (
    pedido_id_pedido INTEGER NOT NULL PRIMARY KEY,
    data_pagamento TIMESTAMP WITHOUT TIME ZONE,
    valor_total_pagamento DOUBLE PRECISION,
    subtotal_produtos NUMERIC(12,2),
    juros_total NUMERIC(12,2),
    taxa_entrega NUMERIC(12,2) NOT NULL DEFAULT 0,
    taxa_embrulho NUMERIC(12,2) NOT NULL DEFAULT 0,
    status_pagamento VARCHAR(40) NOT NULL DEFAULT 'Não confirmado',
    FOREIGN KEY (pedido_id_pedido) REFERENCES pedido(id_pedido)
);

CREATE TABLE pagamento_has_forma_pagamento (
    pagamento_id_pedido INTEGER NOT NULL,
    forma_pagamento_id_forma_pagamento INTEGER NOT NULL,
    valor_pago DOUBLE PRECISION,
    valor_previsto NUMERIC(12,2),
    valor_principal NUMERIC(12,2),
    percentual_juros NUMERIC(5,2) NOT NULL DEFAULT 0,
    valor_juros NUMERIC(12,2) NOT NULL DEFAULT 0,
    parcelas INTEGER,
    precisa_troco BOOLEAN NOT NULL DEFAULT FALSE,
    valor_troco NUMERIC(12,2),
    FOREIGN KEY (pagamento_id_pedido) REFERENCES pagamento(pedido_id_pedido),
    FOREIGN KEY (forma_pagamento_id_forma_pagamento) REFERENCES forma_pagamento(id_forma_pagamento)
);

CREATE TABLE notificacao_admin (
    id_notificacao SERIAL PRIMARY KEY,
    pedido_id_pedido INTEGER NOT NULL,
    tipo VARCHAR(40) NOT NULL DEFAULT 'pagamento_a_verificar',
    criada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    lida_em TIMESTAMP,
    FOREIGN KEY (pedido_id_pedido) REFERENCES pedido(id_pedido)
);

CREATE UNIQUE INDEX ux_notificacao_pedido_tipo ON notificacao_admin (pedido_id_pedido, tipo);

CREATE TABLE recuperacao_senha (
    email_pessoa VARCHAR(75) PRIMARY KEY,
    codigo_hash VARCHAR(64),
    token_hash VARCHAR(64),
    expira_em TIMESTAMP NOT NULL,
    solicitado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verificado_em TIMESTAMP,
    tentativas INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE historico_movimentacao (
    id_historico BIGSERIAL PRIMARY KEY,
    cpf_pessoa VARCHAR(20),
    descricao VARCHAR(500) NOT NULL,
    metodo VARCHAR(10) NOT NULL,
    rota VARCHAR(250) NOT NULL,
    data_hora TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_historico_data_hora ON historico_movimentacao (data_hora DESC);
CREATE INDEX idx_historico_cpf ON historico_movimentacao (cpf_pessoa);

CREATE TABLE comentarios (
    id_comentario BIGSERIAL PRIMARY KEY,
    cpf_comentador VARCHAR(20) NOT NULL REFERENCES pessoa(cpf_pessoa) ON DELETE CASCADE,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    avaliacao SMALLINT NOT NULL CHECK (avaliacao BETWEEN 1 AND 5),
    texto_comentario TEXT NOT NULL CHECK (length(trim(texto_comentario)) BETWEEN 1 AND 1500),
    data_comentario TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_comentario_cliente_produto UNIQUE (cpf_comentador, id_produto)
);
CREATE INDEX idx_comentarios_produto ON comentarios (id_produto);

-- Cadastros de clientes aguardando a confirmação do e-mail (viram pessoa + cliente quando o código é confirmado).
CREATE TABLE cadastro_pendente (
    email VARCHAR(75) PRIMARY KEY,
    cpf VARCHAR(20) NOT NULL,
    dados JSONB NOT NULL,
    codigo_hash VARCHAR(64) NOT NULL,
    expira_em TIMESTAMP NOT NULL,
    tentativas INTEGER NOT NULL DEFAULT 0,
    ultimo_envio TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Controle de estoque: histórico de toda entrada, saída, ajuste, venda e devolução.
CREATE TABLE movimentacao_estoque (
    id_movimentacao BIGSERIAL PRIMARY KEY,
    id_produto INTEGER NOT NULL REFERENCES produto(id_produto) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('entrada','saida','ajuste','venda','devolucao','cadastro','cancelamento')),
    quantidade INTEGER NOT NULL,            -- variação: positiva soma, negativa subtrai
    estoque_anterior INTEGER NOT NULL,
    estoque_posterior INTEGER NOT NULL,
    motivo VARCHAR(250),
    cpf_pessoa VARCHAR(20),
    id_pedido INTEGER,
    data_hora TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_mov_estoque_produto ON movimentacao_estoque (id_produto, data_hora DESC);
CREATE INDEX idx_mov_estoque_data ON movimentacao_estoque (data_hora DESC);


-- =====================================================================
-- INSERTS DA TABELA CARGO
-- =====================================================================
INSERT INTO cargo (id_cargo, nome_cargo) VALUES
(0, 'Vendedor online'),
(1, 'Vendedor'),
(2, 'Gerente'),
(3, 'Caixa'),
(4, 'Supervisor'),
(5, 'Atendente'),
(6, 'Repositor'),
(7, 'Conferente'),
(8, 'Assistente'),
(9, 'Auxiliar'),
(10, 'Diretor');


-- =====================================================================
-- INSERTS DA TABELA PESSOA (incluindo Usuário 0 - Venda na Loja)
-- =====================================================================
INSERT INTO pessoa
(cpf_pessoa, nome_pessoa, data_nascimento_pessoa, senha_pessoa, email_pessoa)
VALUES
('0', 'Usuário 0 (Venda na Loja)', NULL, NULL, NULL),
('10101010101', 'Juliana Dias', '1989-10-25', '1111', 'juliana@email.com'),
('44444444444', 'Ana Lima', '1995-04-25', '.123456', 'ana@email.com'),
('55555555555', 'Lucas Mendes', '1988-05-30', '.123456', 'lucas@email.com'),
('66666666666', 'Fernanda Costa', '1993-06-05', '.123456', 'fernanda@email.com'),
('77777777777', 'Ricardo Alves', '1987-07-10', '.123456', 'ricardo@email.com'),
('88888888888', 'Patrícia Gomes', '1994-08-15', '.123456', 'patricia@email.com'),
('99999999999', 'Marcos Rocha', '1991-09-20', '.123456', 'marcos@email.com'),
('22222222222', 'Maria Souza', '1985-02-15', '.123456', 'maria@email.com'),
('12387980903', 'Berola', '2005-10-16', '12345', 'berola@gmail.com'),
('12345678910', 'Alice Reis', '2000-01-01', 'abc123', 'online@gmail.com'),
('33333333333', 'Carlos Pereira', '1992-03-20', '123456x', 'carlos@email.com'),
('05703371945', 'Quétima da Silva Reis Ferreira', '1980-09-19', 'dhiellys123', 'quetimareis@gmail.com'),
('92929292929', 'Renato Marinho Ferreira', '1982-09-19', '310606', 'renatomarinho@hotmail.com'),
('12381980903', 'Bianca Mariana Reis Ferreira', '2009-07-24', '300606', 'biancamariana@gmail.com'),
('12388899903', 'Dhiellys Gabrieli Reis Ferreira', '2006-06-30', '300606', 'dhireis@gmail.com');


-- =====================================================================
-- INSERTS DA TABELA FUNCIONARIO
-- =====================================================================
INSERT INTO funcionario
(pessoa_cpf_pessoa, salario_funcionario, cargo_id_cargo, porcentagem_comissao_funcionario)
VALUES
('92929292929', 3000.00, 3, 3),
('66666666666', 4000.00, 4, 5),
('55555555555', 5000.00, 5, 9),
('88888888888', 6000.00, 6, 8),
('44444444444', 7000.00, 7, 5),
('12388899903', 8000.00, 8, 0.5),
('77777777777', 9000.00, 9, 1),
('05703371945', 10000.00, 10, 0),
('12381980903', 2000.00, 2, 2),
('99999999999', 20000.00, 1, 10),
('10101010101', 2000.00, 2, 0);


-- =====================================================================
-- INSERTS DA TABELA CLIENTE (incluindo Usuário 0)
-- =====================================================================
INSERT INTO cliente
(pessoa_cpf_pessoa, renda_cliente, data_cadastro_cliente)
VALUES
('0', NULL, CURRENT_DATE),
('33333333333', 4675.98, '2020-09-08'),
('22222222222', 8000.00, '2023-07-08'),
('12387980903', 1500.00, '2020-09-08'),
('12345678910', 32000.00, '2020-09-08'),
('99999999999', 20000.00, '2026-09-08'),
('12381980903', 2000.00, '2020-09-08'),
('10101010101', 3500.00, '2026-09-15'),
('44444444444', 4200.00, '2026-09-16'),
('55555555555', 5100.00, '2026-09-17'),
('66666666666', 2800.00, '2026-09-18'),
('88888888888', NULL, NULL);


-- =====================================================================
-- INSERTS DA TABELA CATEGORIA
-- =====================================================================
INSERT INTO categoria (id_categoria, nome_categoria) VALUES
(1, 'papelaria'),
(2, 'acessório'),
(3, 'utensílio'),
(4, 'perfumaria'),
(5, 'vestimenta'),
(6, 'decoração'),
(7, 'pelúcias'),
(8, 'bolsas e mochilas'),
(9, 'colecionáveis'),
(10, 'presentes');


-- =====================================================================
-- INSERTS DA TABELA UNIDADE_MEDIDA
-- =====================================================================
INSERT INTO unidade_medida
(id_unidade_medida, nome_unidade_medida)
VALUES
('UN', 'Unidade'),
('PC', 'Pacote'),
('DZ', 'Dúzia'),
('CX', 'Caixa'),
('M', 'Metro'),
('KG', 'Quilograma'),
('LT', 'Litro'),
('CM', 'Centímetro'),
('ML', 'Mililitro'),
('JG', 'Jogo');


-- =====================================================================
-- INSERTS DA TABELA PRODUTO
-- =====================================================================
INSERT INTO produto
(id_produto, nome_produto, quantidade_estoque_produto, preco_unitario_produto, id_unidade_medida, id_categoria)
VALUES
(1, 'caderno brochura grande', 11, 13.00, 'UN', 1),
(2, 'caderno brochura pequeno', 19, 7.00, 'UN', 1),
(3, 'caderno espiral 10 matérias', 5, 29.00, 'UN', 1),
(4, 'caderno espiral 15 matérias', 8, 35.00, 'UN', 1),
(5, 'caderneta 96 folhas', 9, 10.00, 'UN', 1),
(6, 'caneta bic azul', 29, 2.00, 'UN', 1),
(7, 'caneta bic preta', 80, 2.00, 'UN', 1),
(8, 'kit caneta colorida', 20, 15.00, 'UN', 1),
(9, 'mochila', 7, 120.00, 'UN', 1),
(10, 'ramona marrom', 100, 1.00, 'DZ', 2),
(11, 'ramona preta', 30, 1.00, 'DZ', 2),
(12, 'presilha de cabelo', 10, 10.00, 'CX', 2),
(13, 'piranha de cabelo', 8, 15.00, 'UN', 2),
(14, 'bolsa', 3, 79.00, 'UN', 2),
(15, 'travessa', 4, 80.00, 'UN', 3),
(16, 'lixeira', 2, 20.00, 'UN', 3),
(17, 'escumadeira', 3, 10.00, 'UN', 3),
(18, 'concha', 1, 7.00, 'UN', 3),
(19, 'colônia luna feminino', 2, 189.00, 'UN', 4),
(20, 'colônia kaiak masculino', 3, 199.00, 'UN', 4),
(21, 'colônia kaiak feminino', 2, 199.00, 'UN', 4),
(22, 'colônia humor feminino', 1, 189.00, 'UN', 4),
(23, 'creme corporal tododia', 8, 78.00, 'UN', 4),
(24, 'sabonete corporal tododia', 7, 33.00, 'CX', 4),
(25, 'óleo corporal ekos', 3, 79.00, 'UN', 4);


-- =====================================================================
-- INSERTS DA TABELA FORMA_PAGAMENTO
-- =====================================================================
INSERT INTO forma_pagamento
(id_forma_pagamento, nome_forma_pagamento)
VALUES
(1, 'Dinheiro'),
(2, 'Cartão de Crédito'),
(3, 'Cartão de Débito'),
(4, 'Pix'),
(5, 'Boleto'),
(6, 'Vale Alimentação'),
(7, 'Transferência Bancária'),
(8, 'Cheque'),
(9, 'Crédito Loja'),
(10, 'Gift Card');


-- =====================================================================
-- INSERTS DA TABELA PEDIDO
-- =====================================================================
INSERT INTO pedido
(id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa, status_pedido, codigo_verificacao)
VALUES
(1, '2026-09-10', '33333333333', '92929292929', 'Entregue', '104829'),
(2, '2026-09-11', '22222222222', '66666666666', 'Entregue', '293847'),
(3, '2026-09-12', '12387980903', '55555555555', 'Entregue', '384756'),
(4, '2026-09-13', '12345678910', '88888888888', 'Entregue', '475619'),
(5, '2026-09-14', '99999999999', '12381980903', 'Entregue', '561928'),
(6, '2026-09-15', '10101010101', '92929292929', 'Entregue', '619283'),
(7, '2026-09-16', '44444444444', '66666666666', 'Entregue', '728394'),
(8, '2026-09-17', '55555555555', '55555555555', 'Entregue', '839405'),
(9, '2026-09-18', '66666666666', '88888888888', 'Entregue', '940516'),
(10, '2026-09-19', '88888888888', '12388899903', 'Em andamento', '152637');


-- =====================================================================
-- INSERTS DA TABELA PEDIDO_HAS_PRODUTO
-- =====================================================================
INSERT INTO pedido_has_produto
(produto_id_produto, pedido_id_pedido, quantidade, preco_unitario)
VALUES
(1, 1, 2, 13.00),
(6, 1, 5, 2.00),
(9, 1, 1, 120.00),
(14, 2, 1, 79.00),
(19, 3, 1, 189.00),
(24, 3, 3, 33.00),
(20, 4, 1, 199.00),
(7, 4, 10, 2.00),
(23, 5, 2, 78.00),
(15, 5, 1, 80.00),
(2, 6, 2, 7.00),
(6, 6, 3, 2.00),
(9, 7, 1, 120.00),
(20, 8, 1, 199.00),
(16, 9, 2, 20.00),
(14, 10, 2, 79.00);


-- =====================================================================
-- INSERTS DA TABELA PAGAMENTO
-- =====================================================================
INSERT INTO pagamento
(pedido_id_pedido, data_pagamento, valor_total_pagamento, status_pagamento)
VALUES
(1, '2026-09-10 10:30:00', 156.00, 'Confirmado'),
(2, '2026-09-11 14:15:00', 79.00, 'Confirmado'),
(3, '2026-09-12 16:40:00', 288.00, 'Confirmado'),
(4, '2026-09-13 11:20:00', 219.00, 'Confirmado'),
(5, '2026-09-14 15:50:00', 236.00, 'Confirmado'),
(6, '2026-09-15 10:15:00', 20.00, 'Confirmado'),
(7, '2026-09-16 13:30:00', 120.00, 'Confirmado'),
(8, '2026-09-17 15:45:00', 199.00, 'Confirmado'),
(9, '2026-09-18 11:10:00', 40.00, 'Confirmado'),
(10, '2026-09-19 16:20:00', 158.00, 'Confirmado');


-- =====================================================================
-- INSERTS DA TABELA PAGAMENTO_HAS_FORMA_PAGAMENTO
-- =====================================================================
INSERT INTO pagamento_has_forma_pagamento
(pagamento_id_pedido, forma_pagamento_id_forma_pagamento, valor_pago)
VALUES
(1, 4, 156.00),
(2, 2, 79.00),
(3, 1, 288.00),
(4, 3, 219.00),
(5, 4, 236.00),
(6, 4, 20.00),
(7, 2, 120.00),
(8, 1, 199.00),
(9, 3, 40.00),
(10, 4, 158.00);


-- =====================================================================
-- INSERTS DA TABELA TABELAS_CARD_MENU
-- =====================================================================
INSERT INTO tabelas_card_menu
(id_tabela, nome_tabela)
VALUES
(1, 'pedidos'),
(2, 'cargos'),
(3, 'pessoas'),
(4, 'clientes'),
(5, 'funcionarios'),
(6, 'formas_pagamento'),
(7, 'categorias'),
(8, 'unidade_medida'),
(9, 'produtos'),
(10, 'devolucoes'),
(11, 'estoque'),
(12, 'promocoes');


-- =====================================================================
-- PERMISSÕES DOS CARGOS (cargo_has_tabela)
-- =====================================================================
INSERT INTO cargo_has_tabela
(id_cargo, id_tabela)
VALUES
-- Gerente
(2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8), (2, 9), (2, 10), (2, 11), (2, 12),
-- Diretor
(10, 1), (10, 2), (10, 3), (10, 4), (10, 5), (10, 6), (10, 7), (10, 8), (10, 9), (10, 10), (10, 11), (10, 12);


-- =====================================================================
-- INSERTS DA TABELA DEVOLUCOES E DEVOLUCAO_HAS_PRODUTO
-- =====================================================================
INSERT INTO devolucoes
(pedido_id_pedido, data_devolucao, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa)
VALUES
(1, '2026-09-10', '33333333333', '92929292929'),
(3, '2026-09-12', '12387980903', '55555555555'),
(4, '2026-09-13', '12345678910', '88888888888'),
(5, '2026-09-14', '99999999999', '12381980903'),
(6, '2026-09-15', '10101010101', '92929292929');

INSERT INTO devolucao_has_produto
(devolucao_id_devolucao, produto_id_produto, quantidade, preco_unitario)
VALUES
(1, 1, 2, 13.00),
(2, 19, 1, 189.00),
(3, 7, 10, 2.00),
(4, 15, 1, 80.00),
(5, 6, 3, 2.00);


-- =====================================================================
-- DADOS ADICIONAIS (tabelas que estavam sem INSERT + colunas novas)
-- Tudo abaixo é acrescentado; nenhum INSERT anterior foi alterado.
-- =====================================================================

-- ---------------------------------------------------------------------
-- PESSOA: telefones (validação ck_pessoa_telefone: DDD + 8 ou 9 dígitos)
-- ---------------------------------------------------------------------
UPDATE pessoa SET telefone_pessoa = '44999010101' WHERE cpf_pessoa = '10101010101';
UPDATE pessoa SET telefone_pessoa = '44999044444' WHERE cpf_pessoa = '44444444444';
UPDATE pessoa SET telefone_pessoa = '44999055555' WHERE cpf_pessoa = '55555555555';
UPDATE pessoa SET telefone_pessoa = '44999066666' WHERE cpf_pessoa = '66666666666';
UPDATE pessoa SET telefone_pessoa = '44999077777' WHERE cpf_pessoa = '77777777777';
UPDATE pessoa SET telefone_pessoa = '44999088888' WHERE cpf_pessoa = '88888888888';
UPDATE pessoa SET telefone_pessoa = '44999099999' WHERE cpf_pessoa = '99999999999';
UPDATE pessoa SET telefone_pessoa = '44999022222' WHERE cpf_pessoa = '22222222222';
UPDATE pessoa SET telefone_pessoa = '44999033333' WHERE cpf_pessoa = '33333333333';
UPDATE pessoa SET telefone_pessoa = '44999123456' WHERE cpf_pessoa = '12387980903';
UPDATE pessoa SET telefone_pessoa = '44999345678' WHERE cpf_pessoa = '12345678910';
UPDATE pessoa SET telefone_pessoa = '44999057033' WHERE cpf_pessoa = '05703371945';
UPDATE pessoa SET telefone_pessoa = '44999929292' WHERE cpf_pessoa = '92929292929';
UPDATE pessoa SET telefone_pessoa = '44999123819' WHERE cpf_pessoa = '12381980903';
UPDATE pessoa SET telefone_pessoa = '44999123888' WHERE cpf_pessoa = '12388899903';


-- =====================================================================
-- INSERTS DA TABELA ENDERECO
-- =====================================================================
INSERT INTO endereco
(pessoa_cpf_pessoa, cep, rua, numero, complemento, bairro, cidade, estado, codigo_ibge)
VALUES
('33333333333', '87302000', 'Avenida Capitão Índio Bandeira', '1200', NULL,        'Centro',        'Campo Mourão', 'PR', '4104303'),
('22222222222', '87302020', 'Rua Mato Grosso',                 '850',  'Apto 12',  'Centro',        'Campo Mourão', 'PR', '4104303'),
('12387980903', '87302040', 'Rua Mato Grosso',                 '450',  NULL,       'Centro',        'Campo Mourão', 'PR', '4104303'),
('12345678910', '87303010', 'Rua Brasil',                      '77',   'Casa 2',   'Jardim Lar Paraná', 'Campo Mourão', 'PR', '4104303'),
('99999999999', '87306050', 'Rua das Palmeiras',               '310',  NULL,       'Jardim Tropical', 'Campo Mourão', 'PR', '4104303'),
('10101010101', '87013000', 'Avenida Brasil',                  '2500', 'Sala 3',   'Zona 4',        'Maringá',      'PR', '4115200'),
('44444444444', '80010000', 'Rua XV de Novembro',              '1000', NULL,       'Centro',        'Curitiba',     'PR', '4106902'),
('55555555555', '86010000', 'Avenida Higienópolis',            '900',  'Bloco B',  'Centro',        'Londrina',     'PR', '4113700'),
('66666666666', '85810000', 'Rua Paraná',                      '1500', NULL,       'Centro',        'Cascavel',     'PR', '4104808'),
('12381980903', '87302060', 'Rua Santa Catarina',              '120',  NULL,       'Centro',        'Campo Mourão', 'PR', '4104303');


-- =====================================================================
-- INSERTS DA TABELA FRETE_LOCALIDADE (fora de Campo Mourão; valores ilustrativos)
-- =====================================================================
INSERT INTO frete_localidade
(codigo_ibge, cidade, estado, distancia_km, origem_distancia, valor_frete)
VALUES
('4115200', 'Maringá',      'PR',  90.0, 'estimada', 19.50),
('4106902', 'Curitiba',     'PR', 360.0, 'estimada', 60.00),
('4113700', 'Londrina',     'PR', 200.0, 'estimada', 36.00),
('4104808', 'Cascavel',     'PR', 130.0, 'estimada', 25.50),
('4109401', 'Guarapuava',   'PR', 190.0, 'estimada', 34.50);


-- =====================================================================
-- INSERTS DA TABELA IMAGENS
-- Arquivos: imagens/imagensProdutos/<id_produto>/<id_imagem>.jpeg
-- (uma imagem principal por produto, na ordem 0; os ids saem 1..25 na ordem dos produtos)
-- =====================================================================
INSERT INTO imagens (id_produto, extensao, ordem)
SELECT id_produto, 'jpeg', 0 FROM produto ORDER BY id_produto;

-- Imagens extras (ordem 1) para alguns produtos
INSERT INTO imagens (id_produto, extensao, ordem) VALUES
(9, 'jpeg', 1),
(19, 'jpeg', 1),
(20, 'jpeg', 1);

-- Foto das categorias (arquivos em imagens/imagensCategoria/<id_categoria>.<extensao>).
-- Descomente somente se os arquivos já existirem nessa pasta:
-- UPDATE categoria SET imagem_extensao = 'jpeg' WHERE id_categoria BETWEEN 1 AND 10;


-- =====================================================================
-- INSERTS DAS TABELAS PROMOCAO E PROMOCAO_PRODUTO
-- =====================================================================
INSERT INTO promocao
(id_promocao, nome_promocao, descricao_promocao, desconto_percentual, data_inicio, data_fim, ativa)
VALUES
(1, 'Natal Parigot',        '10% de desconto em toda a perfumaria',        10.00, '2026-12-01', '2026-12-31', TRUE),
(2, 'Volta às aulas',       '15% de desconto em itens de papelaria',       15.00, '2027-01-10', '2027-02-15', TRUE),
(3, 'Queima de utensílios', '20% de desconto em utensílios selecionados',  20.00, '2026-10-01', '2026-10-31', FALSE);

INSERT INTO promocao_produto (id_promocao, id_produto) VALUES
(1, 19), (1, 20), (1, 21), (1, 22), (1, 23), (1, 24), (1, 25),
(2, 1), (2, 2), (2, 3), (2, 4), (2, 5), (2, 6), (2, 7), (2, 8),
(3, 15), (3, 16), (3, 17), (3, 18);


-- =====================================================================
-- PEDIDO: preenche as colunas novas dos pedidos já existentes
-- (retirada na loja, pagamento confirmado, entrega confirmada pelo cliente)
-- =====================================================================
UPDATE pedido SET entrega_ou_retirada = 'Retirada' WHERE entrega_ou_retirada IS NULL;
UPDATE pedido SET status_pagamento = 'Confirmado'  WHERE status_pagamento IS NULL;

UPDATE pedido
   SET entregue_em            = (data_pedido + INTERVAL '1 day' + INTERVAL '14 hours'),
       confirmacao_entrega    = 'recebido',
       confirmacao_entrega_em = (data_pedido + INTERVAL '1 day' + INTERVAL '17 hours')
 WHERE status_pedido = 'Entregue';


-- =====================================================================
-- NOVOS PEDIDOS (exemplos de cancelamento e estorno)
--   11: entrega em Campo Mourão, cancelado pela loja, estorno confirmado
--   12: retirada, cancelado pelo próprio cliente antes do pagamento
-- =====================================================================
INSERT INTO pedido
(id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa,
 entrega_ou_retirada, status_pedido, status_pagamento, endereco_entrega, nome_destinatario, codigo_verificacao,
 cancelamento_status, cancelamento_origem, cancelamento_motivo, cancelamento_solicitado_em, cancelamento_resposta_em,
 estorno_status, estorno_prazo, estorno_realizado_em, estorno_confirmado_em)
VALUES
(11, '2026-09-20', '12387980903', NULL,
 'Entrega', 'Cancelado', 'Confirmado', 'Rua Mato Grosso, 450 - Centro, Campo Mourão/PR', 'Berola', '315274',
 'cancelado', 'loja', 'Produto avariado no estoque', '2026-09-20 15:00:00', '2026-09-20 16:30:00',
 'confirmado', '2026-09-21 16:30:00', '2026-09-21 09:00:00', '2026-09-21 11:00:00');

INSERT INTO pedido
(id_pedido, data_pedido, cliente_pessoa_cpf_pessoa, funcionario_pessoa_cpf_pessoa,
 entrega_ou_retirada, status_pedido, status_pagamento, codigo_verificacao,
 cancelamento_status, cancelamento_origem, cancelamento_motivo, cancelamento_solicitado_em, cancelamento_resposta_em)
VALUES
(12, '2026-09-22', '12345678910', NULL,
 'Retirada', 'Cancelado', 'Não confirmado', '648120',
 'cancelado', 'cliente', 'Desisti da compra', '2026-09-22 10:10:00', '2026-09-22 10:10:00');

INSERT INTO pedido_has_produto
(produto_id_produto, pedido_id_pedido, quantidade, preco_unitario)
VALUES
(25, 11, 1, 79.00),
(24, 12, 1, 33.00);

INSERT INTO pagamento
(pedido_id_pedido, data_pagamento, valor_total_pagamento, subtotal_produtos, juros_total, taxa_entrega, taxa_embrulho, status_pagamento)
VALUES
(11, '2026-09-20 14:00:00', 85.00, 79.00, 0, 6.00, 0, 'Estornado'),
(12, NULL,                  33.00, 33.00, 0, 0.00, 0, 'Não confirmado');

INSERT INTO pagamento_has_forma_pagamento
(pagamento_id_pedido, forma_pagamento_id_forma_pagamento, valor_pago, valor_previsto, valor_principal, percentual_juros, valor_juros, parcelas, precisa_troco, valor_troco)
VALUES
(11, 4, 85.00, 85.00, 85.00, 0, 0, NULL, FALSE, NULL),
(12, 4, 33.00, 33.00, 33.00, 0, 0, NULL, FALSE, NULL);

-- Detalhamento dos pagamentos já existentes (sem juros, sem taxas)
UPDATE pagamento
   SET subtotal_produtos = valor_total_pagamento::numeric,
       juros_total       = 0
 WHERE subtotal_produtos IS NULL;

UPDATE pagamento_has_forma_pagamento
   SET valor_previsto  = valor_pago::numeric,
       valor_principal = valor_pago::numeric
 WHERE valor_previsto IS NULL;

UPDATE pagamento_has_forma_pagamento
   SET parcelas = 1
 WHERE forma_pagamento_id_forma_pagamento = 2 AND parcelas IS NULL;


-- =====================================================================
-- MOTIVOS DAS DEVOLUÇÕES JÁ CADASTRADAS
-- =====================================================================
UPDATE devolucoes SET motivo_devolucao = 'Produto com defeito'        WHERE pedido_id_pedido = 1 AND motivo_devolucao IS NULL;
UPDATE devolucoes SET motivo_devolucao = 'Presente repetido'          WHERE pedido_id_pedido = 3 AND motivo_devolucao IS NULL;
UPDATE devolucoes SET motivo_devolucao = 'Cor diferente da esperada'  WHERE pedido_id_pedido = 4 AND motivo_devolucao IS NULL;
UPDATE devolucoes SET motivo_devolucao = 'Arrependimento da compra'   WHERE pedido_id_pedido = 5 AND motivo_devolucao IS NULL;
UPDATE devolucoes SET motivo_devolucao = 'Embalagem danificada'       WHERE pedido_id_pedido = 6 AND motivo_devolucao IS NULL;


-- =====================================================================
-- INSERTS DA TABELA NOTIFICACAO_ADMIN
-- =====================================================================
INSERT INTO notificacao_admin
(pedido_id_pedido, tipo, criada_em, lida, lida_em)
VALUES
(10, 'pagamento_a_verificar', '2026-09-19 16:21:00', FALSE, NULL),
(11, 'pagamento_a_verificar', '2026-09-20 14:01:00', TRUE,  '2026-09-20 14:30:00'),
(12, 'pagamento_a_verificar', '2026-09-22 10:00:00', TRUE,  '2026-09-22 10:20:00');


-- =====================================================================
-- INSERTS DA TABELA COMENTARIOS (um por cliente/produto)
-- =====================================================================
INSERT INTO comentarios
(cpf_comentador, id_produto, avaliacao, texto_comentario, data_comentario)
VALUES
('33333333333',  1, 5, 'Caderno ótimo, folhas de boa qualidade e capa resistente.',          '2026-09-12 09:15:00'),
('22222222222', 14, 4, 'Bolsa bonita e espaçosa, só achei o zíper um pouco duro.',           '2026-09-13 18:40:00'),
('12387980903', 19, 5, 'Perfume maravilhoso, fixa muito bem. Chegou bem embalado!',          '2026-09-14 11:05:00'),
('12345678910', 20, 5, 'Fragrância marcante, presenteei meu pai e ele adorou.',              '2026-09-15 20:30:00'),
('99999999999', 23, 4, 'Creme hidratante com cheiro delicioso, rende bastante.',             '2026-09-16 08:50:00'),
('10101010101',  2, 3, 'Atende bem, mas a capa poderia ser mais firme.',                     '2026-09-17 14:20:00'),
('44444444444',  9, 5, 'Mochila resistente e com muitos compartimentos. Recomendo!',         '2026-09-18 19:10:00'),
('55555555555', 20, 4, 'Ótimo perfume, a duração é boa. Entrega rápida.',                    '2026-09-19 10:00:00'),
('66666666666', 16, 3, 'Lixeira cumpre o papel, mas o plástico é um pouco fino.',            '2026-09-20 16:45:00');


-- =====================================================================
-- INSERTS DA TABELA MOVIMENTACAO_ESTOQUE
-- Históricos que fecham exatamente com o estoque atual de cada produto.
-- =====================================================================
INSERT INTO movimentacao_estoque
(id_produto, tipo, quantidade, estoque_anterior, estoque_posterior, motivo, cpf_pessoa, id_pedido, data_hora)
VALUES
-- Produto 9 (mochila): termina em 7
(9,  'cadastro',     9,  0,  9, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:00:00'),
(9,  'venda',       -1,  9,  8, 'Venda - pedido 1',                 '92929292929', 1,    '2026-09-10 10:30:00'),
(9,  'venda',       -1,  8,  7, 'Venda - pedido 7',                 '66666666666', 7,    '2026-09-16 13:30:00'),
-- Produto 14 (bolsa): termina em 3
(14, 'cadastro',     6,  0,  6, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:05:00'),
(14, 'venda',       -1,  6,  5, 'Venda - pedido 2',                 '66666666666', 2,    '2026-09-11 14:15:00'),
(14, 'venda',       -2,  5,  3, 'Venda - pedido 10',                '12388899903', 10,   '2026-09-19 16:20:00'),
-- Produto 20 (colônia kaiak masculino): termina em 3
(20, 'cadastro',     5,  0,  5, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:10:00'),
(20, 'venda',       -1,  5,  4, 'Venda - pedido 4',                 '88888888888', 4,    '2026-09-13 11:20:00'),
(20, 'venda',       -1,  4,  3, 'Venda - pedido 8',                 '55555555555', 8,    '2026-09-17 15:45:00'),
-- Produto 23 (creme corporal): termina em 8
(23, 'cadastro',    10,  0, 10, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:15:00'),
(23, 'venda',       -2, 10,  8, 'Venda - pedido 5',                 '12381980903', 5,    '2026-09-14 15:50:00'),
-- Produto 16 (lixeira): termina em 2
(16, 'cadastro',     4,  0,  4, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:20:00'),
(16, 'venda',       -2,  4,  2, 'Venda - pedido 9',                 '88888888888', 9,    '2026-09-18 11:10:00'),
-- Produto 25 (óleo corporal): ajuste por quebra e pedido cancelado; termina em 3
(25, 'cadastro',     5,  0,  5, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:25:00'),
(25, 'ajuste',      -2,  5,  3, 'Quebra de frascos no estoque',     '05703371945', NULL, '2026-09-05 10:00:00'),
(25, 'venda',       -1,  3,  2, 'Venda - pedido 11',                NULL,          11,   '2026-09-20 14:00:00'),
(25, 'cancelamento', 1,  2,  3, 'Cancelamento do pedido 11',        '05703371945', 11,   '2026-09-20 16:30:00'),
-- Produto 24 (sabonete corporal): pedido cancelado pelo cliente; termina em 7
(24, 'cadastro',    10,  0, 10, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:30:00'),
(24, 'venda',       -3, 10,  7, 'Venda - pedido 3',                 '55555555555', 3,    '2026-09-12 16:40:00'),
(24, 'venda',       -1,  7,  6, 'Venda - pedido 12',                NULL,          12,   '2026-09-22 10:00:00'),
(24, 'cancelamento', 1,  6,  7, 'Cancelamento do pedido 12',        NULL,          12,   '2026-09-22 10:10:00'),
-- Produto 10 (ramona marrom): entrada de reposição; termina em 100
(10, 'cadastro',    60,  0, 60, 'Cadastro inicial do produto',      '05703371945', NULL, '2026-09-01 09:35:00'),
(10, 'entrada',     40, 60, 100,'Reposição de estoque (fornecedor)','05703371945', NULL, '2026-09-08 08:30:00');


-- =====================================================================
-- INSERTS DA TABELA HISTORICO_MOVIMENTACAO (auditoria)
-- =====================================================================
INSERT INTO historico_movimentacao
(cpf_pessoa, descricao, metodo, rota, data_hora)
VALUES
('05703371945', 'Login realizado',                              'POST',   '/login',                  '2026-09-01 08:55:00'),
('05703371945', 'Produtos cadastrados no estoque',              'POST',   '/produtos',               '2026-09-01 09:00:00'),
('05703371945', 'Ajuste de estoque do produto 25 (quebra)',     'POST',   '/estoque/ajuste',         '2026-09-05 10:00:00'),
('05703371945', 'Entrada de estoque do produto 10',             'POST',   '/estoque/entrada',        '2026-09-08 08:30:00'),
('92929292929', 'Pedido 1 registrado na loja',                  'POST',   '/pedidos',                '2026-09-10 10:30:00'),
('10101010101', 'Alteração de dados cadastrais',                'PUT',    '/pessoas/10101010101',    '2026-09-15 09:00:00'),
('05703371945', 'Promoção Natal Parigot criada',                'POST',   '/promocoes',              '2026-11-25 10:00:00'),
('05703371945', 'Pedido 11 cancelado pela loja',                'POST',   '/pedidos/11/cancelar',    '2026-09-20 15:00:00'),
('12345678910', 'Pedido 12 cancelado pelo cliente',             'POST',   '/pedidos/12/cancelar',    '2026-09-22 10:10:00'),
('05703371945', 'Pessoa 12388899903 atualizada',                'PUT',    '/pessoas/12388899903',    '2026-09-23 11:00:00');


-- =====================================================================
-- INSERTS DA TABELA RECUPERACAO_SENHA (exemplo de solicitação expirada)
-- =====================================================================
INSERT INTO recuperacao_senha
(email_pessoa, codigo_hash, token_hash, expira_em, solicitado_em, verificado_em, tentativas)
VALUES
('berola@gmail.com', encode(sha256('482913'::bytea), 'hex'), NULL,
 '2026-09-21 10:15:00', '2026-09-21 10:00:00', NULL, 1);


-- =====================================================================
-- INSERTS DA TABELA CADASTRO_PENDENTE (cadastro aguardando confirmar o e-mail)
-- =====================================================================
INSERT INTO cadastro_pendente
(email, cpf, dados, codigo_hash, expira_em, tentativas, ultimo_envio, criado_em)
VALUES
('novocliente@email.com', '11122233344',
 '{"nome": "Cliente Novo", "data_nascimento": "1999-03-14", "telefone": "44999887766"}'::jsonb,
 encode(sha256('735192'::bytea), 'hex'),
 CURRENT_TIMESTAMP + INTERVAL '15 minutes', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);


-- Atualiza a sequence do pedido após os INSERTs iniciais
SELECT setval(
    pg_get_serial_sequence('public.pedido', 'id_pedido'),
    COALESCE(MAX(id_pedido), 0),
    true
)
FROM public.pedido;

COMMIT;
