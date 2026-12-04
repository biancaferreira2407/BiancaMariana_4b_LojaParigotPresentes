const express = require('express');
const multer = require('multer');
const router = express.Router();
const categoriaController = require('../controllers/categoriaController');
const { autenticar, exigirModulo } = require('../middlewares/authMiddleware');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype) ? cb(null, true) : cb(new Error('Envie uma imagem JPEG, PNG, WEBP ou GIF.'))
});

// Listagem pública: a vitrine da loja precisa das categorias.
router.get('/listar', categoriaController.listarCategorias);

// Demais operações do CRUD: somente administração.
router.get('/:id', autenticar, exigirModulo('categorias'), categoriaController.obterCategoria);
router.post('/', autenticar, exigirModulo('categorias'), categoriaController.criarCategoria);
router.put('/:id', autenticar, exigirModulo('categorias'), categoriaController.atualizarCategoria);
router.delete('/:id', autenticar, exigirModulo('categorias'), categoriaController.deletarCategoria);

// Foto da categoria.
router.post('/:id/imagem', autenticar, exigirModulo('categorias'), (req, res, next) => {
    upload.single('imagem')(req, res, erro => {
        if (erro) return res.status(400).json({ sucesso: false, mensagem: erro.code === 'LIMIT_FILE_SIZE' ? 'A imagem pode ter no máximo 5 MB.' : erro.message });
        next();
    });
}, categoriaController.uploadImagem);
router.delete('/:id/imagem', autenticar, exigirModulo('categorias'), categoriaController.excluirImagem);

module.exports = router;
