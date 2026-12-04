const express = require('express');
const router = express.Router();
const c = require('../controllers/enderecoController');
const { autenticar, exigirCliente, exigirModulo } = require('../middlewares/authMiddleware');

// Consulta de CEP (pública: o cadastro de cliente usa antes de existir login).
router.get('/cep/:cep', c.buscarCep);

// Área do cliente: só enxerga e altera os próprios endereços.
router.get('/meus', autenticar, exigirCliente, c.cliente.listar);
router.post('/meus', autenticar, exigirCliente, c.cliente.criar);
router.put('/meus/:id', autenticar, exigirCliente, c.cliente.atualizar);
router.delete('/meus/:id', autenticar, exigirCliente, c.cliente.excluir);
router.get('/meus/:id/frete', autenticar, exigirCliente, c.cliente.frete);

// Administração.
router.post('/frete', autenticar, exigirModulo('pedidos', 'pessoas'), c.freteAvulso);
router.get('/pessoa/:cpf', autenticar, exigirModulo('pedidos', 'pessoas'), c.admin.listar);
router.get('/pessoa/:cpf/:id/frete', autenticar, exigirModulo('pedidos', 'pessoas'), c.admin.frete);
router.post('/pessoa/:cpf', autenticar, exigirModulo('pessoas'), c.admin.criar);
router.put('/pessoa/:cpf/:id', autenticar, exigirModulo('pessoas'), c.admin.atualizar);
router.delete('/pessoa/:cpf/:id', autenticar, exigirModulo('pessoas'), c.admin.excluir);

module.exports = router;
