const express = require('express');
const router = express.Router();
const pedidoController = require('../controllers/pedidoController');
const autenticarCliente = require('../middlewares/autenticarCliente');
const { autenticar, exigirModulo } = require('../middlewares/authMiddleware');
const acoes = require('../controllers/pedidoAcoesController');

// Área do cliente
router.get('/meus-pedidos', autenticarCliente, pedidoController.listarPedidosCliente);
router.post('/validar-carrinho', pedidoController.validarCarrinho);
router.post('/validar-pagamento', autenticarCliente, pedidoController.validarPagamento);
router.post('/', autenticarCliente, pedidoController.criarPedido);
router.post('/:id/avisar-pagamento', autenticarCliente, pedidoController.avisarPagamento);
router.get('/minhas-notificacoes', autenticarCliente, acoes.minhasNotificacoes);
router.post('/:id/cancelar', autenticarCliente, acoes.cancelarPeloCliente);
router.post('/:id/responder-cancelamento', autenticarCliente, acoes.responderCancelamento);
router.post('/:id/confirmar-entrega', autenticarCliente, acoes.confirmarEntrega);
router.post('/:id/confirmar-estorno', autenticarCliente, acoes.confirmarEstorno);

// Área administrativa
router.post('/admin', autenticar, exigirModulo('pedidos'), pedidoController.criarPedidoAdmin);
router.get('/', autenticar, exigirModulo('pedidos'), pedidoController.listarPedidos);
router.get('/:id', autenticar, exigirModulo('pedidos', 'devolucoes'), pedidoController.obterPedido);
router.patch('/:id/confirmar-pagamento', autenticar, exigirModulo('pedidos'), pedidoController.confirmarPagamento);
router.patch('/:id/status', autenticar, exigirModulo('pedidos'), pedidoController.atualizarStatusPedido);
router.patch('/:id/desfazer-confirmacao', autenticar, exigirModulo('pedidos'), pedidoController.desfazerConfirmacaoPagamento);
router.post('/:id/solicitar-cancelamento', autenticar, exigirModulo('pedidos'), acoes.solicitarCancelamentoLoja);
router.post('/:id/retirar-cancelamento', autenticar, exigirModulo('pedidos'), acoes.retirarCancelamentoLoja);
router.patch('/:id/estorno-realizado', autenticar, exigirModulo('pedidos'), acoes.registrarEstorno);

module.exports = router;
