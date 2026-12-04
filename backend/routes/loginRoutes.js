const express = require('express');
const router = express.Router();

const loginController = require('../controllers/loginController');

const { autenticar, exigirAdmin } = require('../middlewares/authMiddleware');

router.post('/', loginController.login);

// Encerra a sessão (apaga o cookie).
router.post('/sair', loginController.sair);

// Módulos liberados para o cargo do funcionário logado (o menu usa para esconder o que ele não pode acessar).
router.get('/permissoes', autenticar, exigirAdmin, loginController.permissoes);

// Perfis da pessoa logada e troca entre cliente e admin (só para quem tem os dois cadastros).
router.get('/perfis', autenticar, loginController.perfis);
router.post('/trocar-perfil', autenticar, loginController.trocarPerfil);

module.exports = router;