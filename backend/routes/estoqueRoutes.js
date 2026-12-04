const express = require('express');
const router = express.Router();
const controller = require('../controllers/estoqueController');
const { autenticar, exigirModulo } = require('../middlewares/authMiddleware');

// Controle de estoque: somente funcionário cujo cargo tenha o módulo "estoque".
router.get('/resumo', autenticar, exigirModulo('estoque'), controller.resumo);
router.get('/produtos', autenticar, exigirModulo('estoque'), controller.listarProdutos);
router.get('/movimentacoes', autenticar, exigirModulo('estoque'), controller.listarMovimentacoes);
router.post('/movimentar', autenticar, exigirModulo('estoque'), controller.movimentar);
router.put('/minimo/:id', autenticar, exigirModulo('estoque'), controller.definirMinimo);

module.exports = router;
