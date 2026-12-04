const jwt = require('jsonwebtoken');
const { lerToken, origemConfiavel } = require('../cookies/sessao');

module.exports = (req, res, next) => {
    // O token vem no cabeçalho Authorization (telas atuais) ou no cookie httpOnly "sessao".
    const sessao = lerToken(req);

    if (!sessao) {
        return res.status(401).json({
            sucesso: false,
            mensagem: 'Faça o login primeiro.'
        });
    }

    if (sessao.origem === 'cookie' && !origemConfiavel(req)) {
        return res.status(403).json({
            sucesso: false,
            mensagem: 'Origem da requisição não permitida.'
        });
    }

    try {
        const dados = jwt.verify(sessao.token, process.env.JWT_SECRET);

        if (dados.perfil !== 'cliente') {
            return res.status(403).json({
                sucesso: false,
                mensagem: 'Acesso permitido somente para clientes.'
            });
        }

        req.usuario = dados;
        next();

    } catch (erro) {
        return res.status(401).json({
            sucesso: false,
            mensagem: 'Sessão inválida. Faça login novamente.'
        });
    }
};