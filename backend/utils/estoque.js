// Funções compartilhadas de controle de estoque.
// Toda alteração de quantidade (venda, devolução, entrada, saída, ajuste, edição do produto)
// passa por aqui para ficar registrada em movimentacao_estoque.

const TIPOS_MOVIMENTACAO = ['entrada', 'saida', 'ajuste', 'venda', 'devolucao', 'cadastro', 'cancelamento'];

// Grava uma linha no histórico de estoque.
// Usa SAVEPOINT: se o registro do histórico falhar, a venda/devolução em andamento NÃO é perdida.
async function registrarMovimento(client, { idProduto, tipo, antes, depois, motivo, cpf, idPedido }) {
    if (antes === depois) return;
    await client.query('SAVEPOINT mov_estoque');
    try {
        await client.query(
            `INSERT INTO public.movimentacao_estoque
                (id_produto, tipo, quantidade, estoque_anterior, estoque_posterior, motivo, cpf_pessoa, id_pedido)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [idProduto, tipo, depois - antes, antes, depois, motivo ? String(motivo).slice(0, 250) : null, cpf || null, idPedido || null]
        );
        await client.query('RELEASE SAVEPOINT mov_estoque');
    } catch (erro) {
        await client.query('ROLLBACK TO SAVEPOINT mov_estoque');
        console.error('Não foi possível registrar a movimentação de estoque:', erro.message);
    }
}

// Soma (delta > 0) ou subtrai (delta < 0) do estoque de um produto, com o produto travado
// (FOR UPDATE) para duas operações simultâneas não se atropelarem. O estoque nunca fica negativo.
// Deve ser chamada com um client dentro de uma transação (BEGIN já feito).
async function variarEstoque(client, idProduto, delta, { tipo, motivo, cpf, idPedido } = {}) {
    const atual = await client.query(
        'SELECT quantidade_estoque_produto FROM public.produto WHERE id_produto = $1 FOR UPDATE',
        [idProduto]
    );
    if (!atual.rowCount) throw new Error('Produto não encontrado.');

    const antes = Number(atual.rows[0].quantidade_estoque_produto || 0);
    const depois = Math.max(0, antes + Number(delta));

    await client.query('UPDATE public.produto SET quantidade_estoque_produto = $1 WHERE id_produto = $2', [depois, idProduto]);
    await registrarMovimento(client, { idProduto, tipo, antes, depois, motivo, cpf, idPedido });
    return { antes, depois };
}

module.exports = { TIPOS_MOVIMENTACAO, registrarMovimento, variarEstoque };
