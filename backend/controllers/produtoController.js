const { query, pool } = require('../database');
const { registrarMovimento } = require('../utils/estoque');
const fs = require('fs');
const { anexarPromocoes } = require('../utils/promocao');
const { SQL_MIDIA, criarPastaDoProduto, removerPastaDoProduto, arquivoDaImagem, salvarImagem } = require('../utils/produtoMidia');

// Listar todos os produtos
exports.listarProdutos = async (req, res) => {
    try {
        const result = await query(`SELECT pr.*, ${SQL_MIDIA}, COALESCE(ROUND(AVG(c.avaliacao)::numeric, 2), 0) AS media_avaliacao, COUNT(c.id_comentario)::integer AS qtd_avaliacoes FROM public.produto pr LEFT JOIN public.comentarios c ON c.id_produto = pr.id_produto GROUP BY pr.id_produto ORDER BY pr.id_produto`);
        await anexarPromocoes({ query }, result.rows);
        res.json({ sucesso: true, produtos: result.rows });
    } catch (error) {
        console.error('Erro ao listar produtos:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao listar produtos.' });
    }
};

// Obter produto por ID
exports.obterProduto = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) {
            return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        }

        const result = await query(`SELECT pr.*, ${SQL_MIDIA} FROM public.produto pr WHERE pr.id_produto = $1`, [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
        }

        res.json({ sucesso: true, produto: result.rows[0] });
    } catch (error) {
        console.error('Erro ao obter produto:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor.' });
    }
};

// Criar produto
exports.criarProduto = async (req, res) => {
    try {
        const { id_produto, nome_produto, id_unidade_medida, quantidade_estoque_produto, preco_unitario_produto, id_categoria } = req.body;

        const idNumerico = Number(id_produto);
        if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'O ID do produto deve ser um número inteiro positivo.' });
        }

        if (!String(nome_produto || '').trim()) {
            return res.status(400).json({ sucesso: false, mensagem: 'O nome do produto é obrigatório.' });
        }

        if (Number(preco_unitario_produto) < 0 || Number(quantidade_estoque_produto) < 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'Preço e estoque não podem ser negativos.' });
        }

        const sql = `
            INSERT INTO public.produto (id_produto, nome_produto, id_unidade_medida, quantidade_estoque_produto, preco_unitario_produto, id_categoria)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `;

        const values = [
            idNumerico,
            String(nome_produto).trim(),
            id_unidade_medida || null,
            quantidade_estoque_produto || 0,
            preco_unitario_produto || 0.0,
            id_categoria || null
        ];

        const client = await pool.connect();
        let produtoCriado;
        try {
            await client.query('BEGIN');
            const result = await client.query(sql, values);
            produtoCriado = result.rows[0];
            await registrarMovimento(client, {
                idProduto: produtoCriado.id_produto, tipo: 'cadastro', antes: 0,
                depois: Number(produtoCriado.quantidade_estoque_produto || 0),
                motivo: 'Estoque inicial no cadastro do produto', cpf: req.usuario?.cpf
            });
            await client.query('COMMIT');
        } catch (erroTransacao) {
            await client.query('ROLLBACK').catch(() => {});
            throw erroTransacao;
        } finally {
            client.release();
        }
        // Pasta das imagens do produto: imagens/<id_produto>/
        try { criarPastaDoProduto(produtoCriado.id_produto); } catch (erroPasta) { console.error('Não foi possível criar a pasta de imagens:', erroPasta.message); }
        res.status(201).json({ sucesso: true, mensagem: 'Produto inserido com sucesso!', produto: produtoCriado });
    } catch (error) {
        if (error.negocio) return res.status(400).json({ sucesso: false, mensagem: error.message });
        console.error('Erro ao criar produto:', error);
        if (error.code === '23505') {
            return res.status(400).json({ sucesso: false, mensagem: 'Já existe um produto com este ID.' });
        }
        if (error.code === '23503') {
            return res.status(400).json({ sucesso: false, mensagem: 'A unidade de medida ou categoria informada não existe no cadastro.' });
        }
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao inserir produto no banco de dados.' });
    }
};

// Atualizar produto
exports.atualizarProduto = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        const { nome_produto, id_unidade_medida, quantidade_estoque_produto, preco_unitario_produto, id_categoria } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        }
        if (!String(nome_produto || '').trim()) {
            return res.status(400).json({ sucesso: false, mensagem: 'O nome do produto é obrigatório.' });
        }
        if (Number(preco_unitario_produto) < 0 || Number(quantidade_estoque_produto) < 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'Preço e estoque não podem ser negativos.' });
        }

        const sql = `
            UPDATE public.produto 
            SET nome_produto = $1, 
                id_unidade_medida = $2, 
                quantidade_estoque_produto = $3, 
                preco_unitario_produto = $4,
                id_categoria = $5
            WHERE id_produto = $6
            RETURNING *
        `;

        const values = [
            String(nome_produto).trim(),
            id_unidade_medida || null,
            quantidade_estoque_produto || 0,
            preco_unitario_produto || 0.0,
            id_categoria || null,
            id
        ];

        const client = await pool.connect();
        let produtoAtualizado;
        try {
            await client.query('BEGIN');
            const anterior = await client.query('SELECT quantidade_estoque_produto FROM public.produto WHERE id_produto = $1 FOR UPDATE', [id]);
            if (!anterior.rowCount) {
                await client.query('ROLLBACK');
                return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
            }
            const result = await client.query(sql, values);
            produtoAtualizado = result.rows[0];
            // Mudança de quantidade feita direto no cadastro também entra no histórico do estoque.
            await registrarMovimento(client, {
                idProduto: id, tipo: 'ajuste',
                antes: Number(anterior.rows[0].quantidade_estoque_produto || 0),
                depois: Number(produtoAtualizado.quantidade_estoque_produto || 0),
                motivo: 'Quantidade alterada no cadastro do produto', cpf: req.usuario?.cpf
            });
            await client.query('COMMIT');
        } catch (erroTransacao) {
            await client.query('ROLLBACK').catch(() => {});
            throw erroTransacao;
        } finally {
            client.release();
        }

        res.json({ sucesso: true, mensagem: 'Produto alterado com sucesso!', produto: produtoAtualizado });
    } catch (error) {
        if (error.negocio) return res.status(400).json({ sucesso: false, mensagem: error.message });
        console.error('Erro ao atualizar produto:', error);
        if (error.code === '23503') {
            return res.status(400).json({ sucesso: false, mensagem: 'A unidade de medida ou categoria informada não existe no cadastro.' });
        }
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao atualizar produto.' });
    }
};

// Envio de uma ou várias imagens: cada uma vira uma linha em "imagens" e o arquivo imagens/<id_produto>/<id_imagem>.jpeg
exports.uploadImagens = async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID de produto inválido.' });
    if (!req.files || !req.files.length) return res.status(400).json({ sucesso: false, mensagem: 'Nenhuma imagem enviada.' });

    const client = await pool.connect();
    const salvas = [];
    try {
        const existe = await client.query('SELECT 1 FROM public.produto WHERE id_produto = $1', [id]);
        if (!existe.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
        for (const arquivo of req.files) salvas.push(await salvarImagem(client, id, arquivo.buffer));
        res.status(201).json({ sucesso: true, mensagem: salvas.length === 1 ? 'Imagem salva com sucesso!' : `${salvas.length} imagens salvas com sucesso!`, imagens: salvas });
    } catch (error) {
        if (error.negocio) {
            const parcial = salvas.length ? ` (${salvas.length} já foram salvas antes do erro)` : '';
            return res.status(400).json({ sucesso: false, mensagem: error.message + parcial });
        }
        console.error('Erro ao salvar imagens:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao processar as imagens.' });
    } finally {
        client.release();
    }
};

exports.excluirImagem = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10), idImagem = parseInt(req.params.idImagem, 10);
        if (!Number.isInteger(id) || !Number.isInteger(idImagem)) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        const r = await query('DELETE FROM public.imagens WHERE id_imagem = $1 AND id_produto = $2 RETURNING extensao', [idImagem, id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Imagem não encontrada.' });
        fs.rmSync(arquivoDaImagem(id, idImagem, r.rows[0].extensao), { force: true });
        res.json({ sucesso: true, mensagem: 'Imagem excluída.' });
    } catch (error) {
        console.error('Erro ao excluir imagem:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao excluir a imagem.' });
    }
};

// A imagem principal é a de menor "ordem": passa a valer uma ordem menor que todas as outras.
exports.definirImagemPrincipal = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10), idImagem = parseInt(req.params.idImagem, 10);
        if (!Number.isInteger(id) || !Number.isInteger(idImagem)) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        const r = await query(
            `UPDATE public.imagens SET ordem = (SELECT COALESCE(MIN(ordem), 0) - 1 FROM public.imagens WHERE id_produto = $2)
              WHERE id_imagem = $1 AND id_produto = $2 RETURNING id_imagem`, [idImagem, id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Imagem não encontrada.' });
        res.json({ sucesso: true, mensagem: 'Imagem principal definida.' });
    } catch (error) {
        console.error('Erro ao definir imagem principal:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao definir a imagem principal.' });
    }
};

// Deletar produto
exports.deletarProduto = async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        }

        const removido = await query('DELETE FROM public.produto WHERE id_produto = $1 RETURNING id_produto', [id]);
        if (!removido.rowCount) {
            return res.status(404).json({ sucesso: false, mensagem: 'Produto não encontrado.' });
        }

        // Apaga a pasta imagens/<id_produto>/ (as linhas de "imagens" saem junto, por ON DELETE CASCADE).
        try { removerPastaDoProduto(id); } catch (erroPasta) { console.error('Não foi possível apagar a pasta de imagens:', erroPasta.message); }

        res.json({ sucesso: true, mensagem: 'Produto excluído com sucesso!' });
    } catch (error) {
        console.error('Erro ao deletar produto:', error);
        if (error.code === '23503') {
            return res.status(409).json({ sucesso: false, mensagem: 'Não é possível excluir: o produto já faz parte de pedidos ou devoluções.' });
        }
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao excluir produto.' });
    }
};