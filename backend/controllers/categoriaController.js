const { pool, query } = require('../database');
const { SQL_IMAGEM_CATEGORIA, salvarImagemCategoria, removerArquivoCategoria } = require('../utils/produtoMidia');

exports.listarCategorias = async (req, res) => {
    try {
        const result = await query(`SELECT c.*, ${SQL_IMAGEM_CATEGORIA} FROM public.categoria c ORDER BY c.id_categoria`);
        res.json({ sucesso: true, categorias: result.rows });
    } catch (error) {
        console.error('Erro ao listar categorias:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao listar categorias.' });
    }
};

exports.obterCategoria = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        }
        const result = await query(`SELECT c.*, ${SQL_IMAGEM_CATEGORIA} FROM public.categoria c WHERE c.id_categoria = $1`, [id]);
        if (result.rows.length === 0) return res.status(404).json({ sucesso: false, mensagem: 'Categoria não encontrada.' });
        res.json({ sucesso: true, categoria: result.rows[0] });
    } catch (error) {
        console.error('Erro ao obter categoria:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro interno do servidor.' });
    }
};

exports.criarCategoria = async (req, res) => {
    try {
        const id = Number(req.body.id_categoria);
        const nome = String(req.body.nome_categoria || '').trim();
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'O ID da categoria deve ser um número inteiro positivo.' });
        if (!nome) return res.status(400).json({ sucesso: false, mensagem: 'O nome da categoria é obrigatório.' });
        const result = await query('INSERT INTO public.categoria (id_categoria, nome_categoria) VALUES ($1, $2) RETURNING *', [id, nome]);
        res.status(201).json({ sucesso: true, mensagem: 'Categoria inserida com sucesso!', categoria: result.rows[0] });
    } catch (error) {
        console.error('Erro ao criar categoria:', error);
        if (error.code === '23505') return res.status(400).json({ sucesso: false, mensagem: 'Este ID já está cadastrado.' });
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao inserir categoria no banco de dados.' });
    }
};

exports.atualizarCategoria = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const nome = String(req.body.nome_categoria || '').trim();
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        if (!nome) return res.status(400).json({ sucesso: false, mensagem: 'O nome da categoria é obrigatório.' });
        const result = await query('UPDATE public.categoria SET nome_categoria = $1 WHERE id_categoria = $2 RETURNING *', [nome, id]);
        if (result.rows.length === 0) return res.status(404).json({ sucesso: false, mensagem: 'Categoria não encontrada.' });
        res.json({ sucesso: true, mensagem: 'Categoria alterada com sucesso!', categoria: result.rows[0] });
    } catch (error) {
        console.error('Erro ao atualizar categoria:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao atualizar categoria.' });
    }
};

exports.deletarCategoria = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        const result = await query('DELETE FROM public.categoria WHERE id_categoria = $1 RETURNING id_categoria, imagem_extensao', [id]);
        if (result.rowCount === 0) return res.status(404).json({ sucesso: false, mensagem: 'Categoria não encontrada.' });
        removerArquivoCategoria(id, result.rows[0].imagem_extensao);
        res.json({ sucesso: true, mensagem: 'Categoria excluída com sucesso!' });
    } catch (error) {
        console.error('Erro ao deletar categoria:', error);
        if (error.code === '23503') return res.status(400).json({ sucesso: false, mensagem: 'Não é possível excluir: existem produtos associados a esta categoria.' });
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao excluir categoria.' });
    }
};

// Foto da categoria (uma por categoria): imagens/imagensCategoria/<id_categoria>.jpeg
exports.uploadImagem = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        if (!req.file) return res.status(400).json({ sucesso: false, mensagem: 'Nenhuma imagem enviada.' });
        const url = await salvarImagemCategoria(pool, id, req.file.buffer);
        res.status(201).json({ sucesso: true, mensagem: 'Foto da categoria salva!', imagem: url });
    } catch (error) {
        if (error.negocio) return res.status(error.message === 'Categoria não encontrada.' ? 404 : 400).json({ sucesso: false, mensagem: error.message });
        console.error('Erro ao salvar foto da categoria:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao processar a imagem.' });
    }
};

exports.excluirImagem = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ sucesso: false, mensagem: 'ID inválido.' });
        const r = await query('UPDATE public.categoria c SET imagem_extensao = NULL FROM (SELECT imagem_extensao FROM public.categoria WHERE id_categoria = $1) antes WHERE c.id_categoria = $1 RETURNING antes.imagem_extensao AS antiga', [id]);
        if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Categoria não encontrada.' });
        removerArquivoCategoria(id, r.rows[0].antiga);
        res.json({ sucesso: true, mensagem: 'Foto da categoria removida.' });
    } catch (error) {
        console.error('Erro ao remover foto da categoria:', error);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao remover a foto.' });
    }
};
