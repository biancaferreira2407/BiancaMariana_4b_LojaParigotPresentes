const { pool, query } = require('../database');
const { promocoesVigentes, precoComDesconto, HOJE_SQL } = require('../utils/promocao');
const erroNegocio = require('../utils/erroNegocio');

const SQL_PROMOCAO = `
    SELECT pm.id_promocao, pm.nome_promocao, pm.descricao_promocao, pm.desconto_percentual, pm.ativa,
           to_char(pm.data_inicio, 'YYYY-MM-DD') AS data_inicio, to_char(pm.data_fim, 'YYYY-MM-DD') AS data_fim,
           CASE WHEN NOT pm.ativa THEN 'inativa'
                WHEN ${HOJE_SQL} < pm.data_inicio THEN 'agendada'
                WHEN ${HOJE_SQL} > pm.data_fim THEN 'encerrada'
                ELSE 'vigente' END AS situacao,
           COALESCE((SELECT json_agg(json_build_object('id_produto', pr.id_produto, 'nome_produto', pr.nome_produto) ORDER BY pr.id_produto)
                       FROM public.promocao_produto pp JOIN public.produto pr ON pr.id_produto = pp.id_produto
                      WHERE pp.id_promocao = pm.id_promocao), '[]'::json) AS produtos
      FROM public.promocao pm`;

function validar(corpo, idDaUrl) {
    const id = Number(idDaUrl ?? corpo.id_promocao);
    const nome = String(corpo.nome_promocao ?? '').replace(/\s+/g, ' ').trim();
    const descricao = String(corpo.descricao_promocao ?? '').trim();
    const desconto = Number(String(corpo.desconto_percentual ?? '').replace(',', '.'));
    const inicio = String(corpo.data_inicio ?? ''), fim = String(corpo.data_fim ?? '');
    const dataValida = t => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t));
    const produtos = [...new Set((Array.isArray(corpo.produtos) ? corpo.produtos : []).map(Number))];

    if (!Number.isInteger(id) || id <= 0) throw erroNegocio('Informe um ID de promoção válido (número inteiro positivo).');
    if (nome.length < 3 || nome.length > 60) throw erroNegocio('O nome da promoção deve ter entre 3 e 60 caracteres.');
    if (descricao.length > 200) throw erroNegocio('A descrição deve ter no máximo 200 caracteres.');
    if (!Number.isFinite(desconto) || desconto <= 0 || desconto > 90) throw erroNegocio('O desconto deve ser maior que 0% e no máximo 90%.');
    if (!dataValida(inicio) || !dataValida(fim)) throw erroNegocio('Informe a data de início e a data de fim.');
    if (fim < inicio) throw erroNegocio('A data de fim não pode ser anterior à data de início.');
    if (!produtos.length || produtos.some(p => !Number.isInteger(p) || p <= 0)) throw erroNegocio('Selecione pelo menos um produto para a promoção.');
    return { id, nome, descricao: descricao || null, desconto: Math.round(desconto * 100) / 100, inicio, fim, ativa: corpo.ativa !== false && corpo.ativa !== 'false', produtos };
}

async function gravarProdutos(client, idPromocao, produtos) {
    const existentes = await client.query('SELECT id_produto FROM public.produto WHERE id_produto = ANY($1::integer[])', [produtos]);
    if (existentes.rowCount !== produtos.length) throw erroNegocio('Um dos produtos selecionados não existe mais.');
    await client.query('DELETE FROM public.promocao_produto WHERE id_promocao = $1', [idPromocao]);
    await client.query('INSERT INTO public.promocao_produto (id_promocao, id_produto) SELECT $1, UNNEST($2::integer[])', [idPromocao, produtos]);
}

function responderErro(res, error, contexto) {
    if (error.negocio) return res.status(400).json({ sucesso: false, mensagem: error.message });
    console.error(`Erro em promoção (${contexto}):`, error);
    return res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao processar a promoção.' });
}

// Pública: promoções vigentes agora, para a seção "Promoções" da loja.
exports.listarVigentes = async (req, res) => {
    try {
        const r = await query(`${SQL_PROMOCAO} WHERE pm.ativa AND ${HOJE_SQL} BETWEEN pm.data_inicio AND pm.data_fim ORDER BY pm.desconto_percentual DESC, pm.id_promocao`);
        res.json({ sucesso: true, promocoes: r.rows });
    } catch (error) { responderErro(res, error, 'listarVigentes'); }
};

// Administração.
exports.listar = async (req, res) => {
    try {
        const r = await query(`${SQL_PROMOCAO} ORDER BY pm.id_promocao`);
        res.json({ sucesso: true, promocoes: r.rows });
    } catch (error) { responderErro(res, error, 'listar'); }
};

exports.obter = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        const r = await query(`${SQL_PROMOCAO} WHERE pm.id_promocao = $1`, [id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Promoção não encontrada.' });
        res.json({ sucesso: true, promocao: r.rows[0] });
    } catch (error) { responderErro(res, error, 'obter'); }
};

exports.criar = async (req, res) => {
    const client = await pool.connect();
    try {
        const d = validar(req.body);
        await client.query('BEGIN');
        const existe = await client.query('SELECT 1 FROM public.promocao WHERE id_promocao = $1', [d.id]);
        if (existe.rowCount) throw erroNegocio('Já existe uma promoção com este ID.');
        await client.query(
            `INSERT INTO public.promocao (id_promocao, nome_promocao, descricao_promocao, desconto_percentual, data_inicio, data_fim, ativa)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`, [d.id, d.nome, d.descricao, d.desconto, d.inicio, d.fim, d.ativa]);
        await gravarProdutos(client, d.id, d.produtos);
        await client.query('COMMIT');
        res.status(201).json({ sucesso: true, mensagem: 'Promoção criada com sucesso!' });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        responderErro(res, error, 'criar');
    } finally { client.release(); }
};

exports.atualizar = async (req, res) => {
    const client = await pool.connect();
    try {
        const d = validar(req.body, req.params.id);
        await client.query('BEGIN');
        const r = await client.query(
            `UPDATE public.promocao SET nome_promocao=$2, descricao_promocao=$3, desconto_percentual=$4, data_inicio=$5, data_fim=$6, ativa=$7
              WHERE id_promocao = $1`, [d.id, d.nome, d.descricao, d.desconto, d.inicio, d.fim, d.ativa]);
        if (!r.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ sucesso: false, mensagem: 'Promoção não encontrada.' }); }
        await gravarProdutos(client, d.id, d.produtos);
        await client.query('COMMIT');
        res.json({ sucesso: true, mensagem: 'Promoção atualizada com sucesso!' });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        responderErro(res, error, 'atualizar');
    } finally { client.release(); }
};

exports.excluir = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        // Pedidos já feitos guardam o preço pago, então excluir a promoção não altera o histórico.
        const r = await query('DELETE FROM public.promocao WHERE id_promocao = $1', [id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Promoção não encontrada.' });
        res.json({ sucesso: true, mensagem: 'Promoção excluída com sucesso!' });
    } catch (error) { responderErro(res, error, 'excluir'); }
};
