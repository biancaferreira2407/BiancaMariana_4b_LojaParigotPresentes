// Erro com mensagem própria para o usuário (diferente de uma falha inesperada do servidor).
module.exports = function erroNegocio(mensagem) {
    const erro = new Error(mensagem);
    erro.negocio = true;
    return erro;
};
