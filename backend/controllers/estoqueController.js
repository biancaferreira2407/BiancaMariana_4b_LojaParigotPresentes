const { pool, query } = require('../database');
const { TIPOS_MOVIMENTACAO, variarEstoque } = require('../utils/estoque');

const LIMITE_QUANTIDADE = 1000000;
const ESTOQUE_MINIMO_PADRAO = 5;

// Cria o que o controle de estoque precisa, caso ainda não exista (bancos já em uso
// não precisam rodar script). Chamada uma vez na inicialização do servidor.
exports.garantirEstrutura = async () => {
    await query(`ALTER TABLE public.produto ADD COLUMN IF NOT EXISTS estoque_minimo_produto INTEGER NOT NULL DEFAULT ${ESTOQUE_MINIMO_PADRAO}`);

    await query(`
        CREATE TABLE IF NOT EXISTS public.movimentacao_estoque (
            id_movimentacao BIGSERIAL PRIMARY KEY,
            id_produto INTEGER NOT NULL REFERENCES public.produto(id_produto) ON DELETE CASCADE,
            tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('entrada','saida','ajuste','venda','devolucao','cadastro','cancelamento')),
            quantidade INTEGER NOT NULL,
            estoque_anterior INTEGER NOT NULL,
            estoque_posterior INTEGER NOT NULL,
            motivo VARCHAR(250),
            cpf_pessoa VARCHAR(20),
            id_pedido INTEGER,
            data_hora TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    // Bancos que já tinham a tabela: libera também o tipo 'cancelamento'.
    await query('ALTER TABLE public.movimentacao_estoque DROP CONSTRAINT IF EXISTS movimentacao_estoque_tipo_check');
    await query(`ALTER TABLE public.movimentacao_estoque ADD CONSTRAINT movimentacao_estoque_tipo_check
                 CHECK (tipo IN ('entrada','saida','ajuste','venda','devolucao','cadastro','cancelamento'))`);
    await query('CREATE INDEX IF NOT EXISTS idx_mov_estoque_produto ON public.movimentacao_estoque (id_produto, data_hora DESC)');
    await query('CREATE INDEX IF NOT EXISTS idx_mov_estoque_data ON public.movimentacao_estoque (data_hora DESC)');

    // Módulo "estoque" nas permissões de cargo. Ao ser criado, é liberado para os cargos
    // que já acessam "produtos" (depois o gerente pode ajustar na tela de Cargos).
    const modulo = await query("SELECT id_tabela FROM public.tabelas_card_menu WHERE nome_tabela = 'estoque'");
    if (!modulo.rowCount) {
        const novo = await query("INSERT INTO public.tabelas_card_menu (id_tabela, nome_tabela) SELECT COALESCE(MAX(id_tabela), 0) + 1, 'estoque' FROM public.tabelas_card_menu RETURNING id_tabela");
        const idNovo = novo.rows[0].id_tabela;
        await query(
            `INSERT INTO public.cargo_has_tabela (id_cargo, id_tabela)
             SELECT ct.id_cargo, $1 FROM public.cargo_has_tabela ct
             JOIN public.tabelas_card_menu t ON t.id_tabela = ct.id_tabela
             WHERE t.nome_tabela = 'produtos'
             ON CONFLICT DO NOTHING`,
            [idNovo]
        );
    }
};

// Situação do produto calculada no banco (mesma regra para resumo e lista).
const SQL_SITUACAO = `
    CASE
        WHEN COALESCE(pr.quantidade_estoque_produto, 0) <= 0 THEN 'esgotado'
        WHEN COALESCE(pr.quantidade_estoque_produto, 0) <= pr.estoque_minimo_produto THEN 'baixo'
        ELSE 'normal'
    END`;

const inteiro = valor => (/^\d+$/.test(String(valor ?? '').trim()) ? Number(valor) : NaN);

// Cartões do topo da tela.
exports.resumo = async (req, res) => {
    try {
        const r = await query(`
            SELECT COUNT(*)::int AS total_produtos,
                   COALESCE(SUM(GREATEST(COALESCE(pr.quantidade_estoque_produto, 0), 0)), 0)::int AS total_unidades,
                   COALESCE(SUM(GREATEST(COALESCE(pr.quantidade_estoque_produto, 0), 0) * COALESCE(pr.preco_unitario_produto, 0)), 0)::float AS valor_estoque,
                   COUNT(*) FILTER (WHERE ${SQL_SITUACAO} = 'esgotado')::int AS esgotados,
                   COUNT(*) FILTER (WHERE ${SQL_SITUACAO} = 'baixo')::int AS baixos
            FROM public.produto pr
        `);
        res.json({ sucesso: true, resumo: r.rows[0] });
    } catch (erro) {
        console.error('Erro ao montar resumo do estoque:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao carregar o resumo do estoque.' });
    }
};

// Posição atual: os que precisam de atenção (esgotados, depois baixos) aparecem primeiro.
exports.listarProdutos = async (req, res) => {
    try {
        const busca = String(req.query.busca || '').trim().slice(0, 60);
        const situacao = ['esgotado', 'baixo', 'normal'].includes(req.query.situacao) ? req.query.situacao : null;
        const categoria = inteiro(req.query.categoria);

        const r = await query(`
            SELECT * FROM (
                SELECT pr.id_produto, pr.nome_produto,
                       COALESCE(pr.quantidade_estoque_produto, 0) AS quantidade,
                       pr.estoque_minimo_produto AS estoque_minimo,
                       COALESCE(pr.preco_unitario_produto, 0)::float AS preco,
                       (GREATEST(COALESCE(pr.quantidade_estoque_produto, 0), 0) * COALESCE(pr.preco_unitario_produto, 0))::float AS valor_em_estoque,
                       pr.id_unidade_medida, pr.id_categoria, c.nome_categoria,
                       ${SQL_SITUACAO} AS situacao
                FROM public.produto pr
                LEFT JOIN public.categoria c ON c.id_categoria = pr.id_categoria
            ) t
            WHERE ($1::text IS NULL OR t.nome_produto ILIKE '%' || $1 || '%' OR t.id_produto::text = $1)
              AND ($2::text IS NULL OR t.situacao = $2)
              AND ($3::int IS NULL OR t.id_categoria = $3)
            ORDER BY CASE t.situacao WHEN 'esgotado' THEN 0 WHEN 'baixo' THEN 1 ELSE 2 END, t.quantidade, t.nome_produto
        `, [busca || null, situacao, Number.isNaN(categoria) ? null : categoria]);

        res.json({ sucesso: true, produtos: r.rows });
    } catch (erro) {
        console.error('Erro ao listar estoque:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao listar o estoque.' });
    }
};

// Histórico de movimentações (mais recentes primeiro).
exports.listarMovimentacoes = async (req, res) => {
    try {
        const idProduto = inteiro(req.query.id_produto);
        const tipo = TIPOS_MOVIMENTACAO.includes(req.query.tipo) ? req.query.tipo : null;
        const limite = Math.min(Math.max(inteiro(req.query.limite) || 200, 1), 1000);

        const r = await query(`
            SELECT m.id_movimentacao, m.id_produto, pr.nome_produto, pr.id_unidade_medida,
                   m.tipo, m.quantidade, m.estoque_anterior, m.estoque_posterior,
                   m.motivo, m.id_pedido, m.cpf_pessoa, pe.nome_pessoa, m.data_hora
            FROM public.movimentacao_estoque m
            JOIN public.produto pr ON pr.id_produto = m.id_produto
            LEFT JOIN public.pessoa pe ON pe.cpf_pessoa = m.cpf_pessoa
            WHERE ($1::int IS NULL OR m.id_produto = $1)
              AND ($2::text IS NULL OR m.tipo = $2)
            ORDER BY m.data_hora DESC, m.id_movimentacao DESC
            LIMIT $3
        `, [Number.isNaN(idProduto) ? null : idProduto, tipo, limite]);

        res.json({ sucesso: true, movimentacoes: r.rows });
    } catch (erro) {
        console.error('Erro ao listar movimentações de estoque:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao listar as movimentações.' });
    }
};

// Entrada (soma), saída (subtrai) ou ajuste (define a quantidade contada).
exports.movimentar = async (req, res) => {
    const idProduto = inteiro(req.body.id_produto);
    const tipo = String(req.body.tipo || '');
    const quantidade = inteiro(req.body.quantidade);
    const motivo = String(req.body.motivo || '').trim();

    if (!Number.isInteger(idProduto) || idProduto <= 0)
        return res.status(400).json({ sucesso: false, mensagem: 'Produto inválido.' });
    if (!['entrada', 'saida', 'ajuste'].includes(tipo))
        return res.status(400).json({ sucesso: false, mensagem: 'Escolha entrada, saída ou ajuste.' });
    if (!Number.isInteger(quantidade) || quantidade > LIMITE_QUANTIDADE || (tipo !== 'ajuste' && quantidade <= 0))
        return res.status(400).json({ sucesso: false, mensagem: tipo === 'ajuste' ? 'Informe a quantidade contada (número inteiro, 0 ou mais).' : 'Informe uma quantidade inteira maior que zero.' });
    if (motivo.length > 250)
        return res.status(400).json({ sucesso: false, mensagem: 'O motivo pode ter no máximo 250 caracteres.' });
    if (tipo !== 'entrada' && motivo.length < 3)
        return res.status(400).json({ sucesso: false, mensagem: 'Informe o motivo (ex.: perda, quebra, contagem de inventário).' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const atual = await client.query('SELECT quantidade_estoque_produto FROM public.produto WHERE id_produto = $1 FOR UPDATE', [idProduto]);
        if (!atual.rowCount) {
            await client.query('ROLLBACK');
            return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
        }
        const estoqueAtual = Number(atual.rows[0].quantidade_estoque_produto || 0);

        let delta;
        if (tipo === 'entrada') delta = quantidade;
        else if (tipo === 'saida') delta = -quantidade;
        else delta = quantidade - estoqueAtual;

        if (tipo === 'saida' && quantidade > estoqueAtual) {
            await client.query('ROLLBACK');
            return res.status(400).json({ sucesso: false, mensagem: `Saída maior que o estoque disponível (${estoqueAtual}).` });
        }
        if (delta === 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ sucesso: false, mensagem: 'O estoque já está com essa quantidade.' });
        }

        const padrao = tipo === 'entrada' ? 'Entrada de mercadoria' : '';
        const resultado = await variarEstoque(client, idProduto, delta, {
            tipo,
            motivo: motivo || padrao,
            cpf: req.usuario.cpf
        });
        await client.query('COMMIT');

        res.json({
            sucesso: true,
            mensagem: `Estoque atualizado: ${resultado.antes} → ${resultado.depois}.`,
            estoque_anterior: resultado.antes,
            estoque_atual: resultado.depois
        });
    } catch (erro) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Erro ao movimentar estoque:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao movimentar o estoque.' });
    } finally {
        client.release();
    }
};

// Define o estoque mínimo (abaixo dele o produto aparece como "baixo").
exports.definirMinimo = async (req, res) => {
    const id = inteiro(req.params.id);
    const minimo = inteiro(req.body.estoque_minimo);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'Produto inválido.' });
    if (!Number.isInteger(minimo) || minimo > LIMITE_QUANTIDADE)
        return res.status(400).json({ sucesso: false, mensagem: 'Informe um estoque mínimo inteiro, 0 ou mais.' });

    try {
        const r = await query('UPDATE public.produto SET estoque_minimo_produto = $1 WHERE id_produto = $2 RETURNING id_produto', [minimo, id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
        res.json({ sucesso: true, mensagem: 'Estoque mínimo atualizado.' });
    } catch (erro) {
        console.error('Erro ao definir estoque mínimo:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao atualizar o estoque mínimo.' });
    }
};
