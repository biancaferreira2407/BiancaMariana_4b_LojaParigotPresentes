// Promoções: desconto percentual aplicado a produtos durante um período.
// Uma promoção vale quando está "ativa" e a data de hoje (horário de Brasília) está entre data_inicio e data_fim.
// Se um produto estiver em mais de uma promoção vigente, vale a de maior desconto.
const { query } = require('../database');

const HOJE_SQL = "(NOW() AT TIME ZONE 'America/Sao_Paulo')::date";

async function garantirEstrutura() {
    await query(`CREATE TABLE IF NOT EXISTS public.promocao (
        id_promocao INTEGER PRIMARY KEY,
        nome_promocao VARCHAR(60) NOT NULL,
        descricao_promocao VARCHAR(200),
        desconto_percentual NUMERIC(5,2) NOT NULL CHECK (desconto_percentual > 0 AND desconto_percentual <= 90),
        data_inicio DATE NOT NULL,
        data_fim DATE NOT NULL,
        ativa BOOLEAN NOT NULL DEFAULT TRUE,
        CONSTRAINT ck_promocao_periodo CHECK (data_fim >= data_inicio)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS public.promocao_produto (
        id_promocao INTEGER NOT NULL REFERENCES public.promocao(id_promocao) ON DELETE CASCADE,
        id_produto INTEGER NOT NULL REFERENCES public.produto(id_produto) ON DELETE CASCADE,
        PRIMARY KEY (id_promocao, id_produto)
    )`);
    await query('CREATE INDEX IF NOT EXISTS idx_promocao_produto_produto ON public.promocao_produto (id_produto)');

    // Módulo "promocoes" no menu do admin. Cargos que já gerenciam categorias passam a gerenciar promoções também.
    const modulo = await query("SELECT id_tabela FROM public.tabelas_card_menu WHERE nome_tabela = 'promocoes'");
    let idTabela;
    if (modulo.rowCount) idTabela = modulo.rows[0].id_tabela;
    else {
        idTabela = (await query(
            "INSERT INTO public.tabelas_card_menu (id_tabela, nome_tabela) SELECT COALESCE(MAX(id_tabela), 0) + 1, 'promocoes' FROM public.tabelas_card_menu RETURNING id_tabela"
        )).rows[0].id_tabela;
        await query(
            `INSERT INTO public.cargo_has_tabela (id_cargo, id_tabela)
             SELECT ct.id_cargo, $1 FROM public.cargo_has_tabela ct
               JOIN public.tabelas_card_menu t ON t.id_tabela = ct.id_tabela AND t.nome_tabela = 'categorias'
             ON CONFLICT DO NOTHING`, [idTabela]
        );
    }
}

// Preço final em reais (arredondado em centavos) para um desconto percentual.
function precoComDesconto(precoReais, descontoPercentual) {
    const centavos = Math.round(Number(precoReais) * 100);
    const final = Math.round(centavos * (1 - Number(descontoPercentual) / 100));
    return final / 100;
}

// Melhor promoção vigente de cada produto. ids = null busca todos. Retorna Map(id_produto -> { id_promocao, nome, desconto, data_fim }).
async function promocoesVigentes(db, ids = null) {
    const r = await db.query(
        `SELECT DISTINCT ON (pp.id_produto) pp.id_produto, pm.id_promocao, pm.nome_promocao,
                pm.desconto_percentual, to_char(pm.data_fim, 'YYYY-MM-DD') AS data_fim
           FROM public.promocao_produto pp
           JOIN public.promocao pm ON pm.id_promocao = pp.id_promocao
          WHERE pm.ativa AND ${HOJE_SQL} BETWEEN pm.data_inicio AND pm.data_fim
            ${ids ? 'AND pp.id_produto = ANY($1::integer[])' : ''}
          ORDER BY pp.id_produto, pm.desconto_percentual DESC, pm.id_promocao`,
        ids ? [ids] : []
    );
    return new Map(r.rows.map(l => [Number(l.id_produto), {
        id_promocao: l.id_promocao, nome: l.nome_promocao, desconto: Number(l.desconto_percentual), data_fim: l.data_fim
    }]));
}

// Acrescenta { promocao, preco_promocional } aos produtos que estão em promoção vigente.
async function anexarPromocoes(db, produtos) {
    if (!produtos.length) return produtos;
    const mapa = await promocoesVigentes(db, produtos.map(p => Number(p.id_produto)));
    for (const p of produtos) {
        const promo = mapa.get(Number(p.id_produto));
        p.promocao = promo || null;
        p.preco_promocional = promo ? precoComDesconto(p.preco_unitario_produto, promo.desconto) : null;
    }
    return produtos;
}

module.exports = { garantirEstrutura, precoComDesconto, promocoesVigentes, anexarPromocoes, HOJE_SQL };
