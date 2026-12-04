
const express = require('express');
const router = express.Router();

const cadastroController = require('../controllers/cadastroController');

router.post('/cliente', cadastroController.cadastrarCliente);
router.post('/confirmar', cadastroController.confirmarCadastro);
router.post('/reenviar-codigo', cadastroController.reenviarCodigo);

module.exports = router;
