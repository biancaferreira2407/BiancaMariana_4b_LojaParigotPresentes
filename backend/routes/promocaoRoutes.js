const express = require('express');
const router = express.Router();
const c = require('../controllers/promocaoController');
const { autenticar, exigirModulo } = require('../middlewares/authMiddleware');

// Pública: a loja mostra as promoções vigentes.
router.get('/vigentes', c.listarVigentes);

// CRUD: somente administração (módulo "promocoes" do cargo).
router.get('/', autenticar, exigirModulo('promocoes'), c.listar);
router.get('/:id', autenticar, exigirModulo('promocoes'), c.obter);
router.post('/', autenticar, exigirModulo('promocoes'), c.criar);
router.put('/:id', autenticar, exigirModulo('promocoes'), c.atualizar);
router.delete('/:id', autenticar, exigirModulo('promocoes'), c.excluir);

module.exports = router;
