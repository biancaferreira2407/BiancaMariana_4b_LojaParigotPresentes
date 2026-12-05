// Imagens dos produtos e fotos das categorias.
//
// Estrutura de pastas:
//   imagens/imagensProdutos/<id_produto>/<id_imagem>.jpeg   (a pasta do produto é criada no cadastro do produto;
//                                                            o nome do arquivo é o id da linha na tabela "imagens")
//   imagens/imagensCategoria/<id_categoria>.jpeg            (uma foto por categoria)
// Em cada produto, a imagem com menor "ordem" é a principal (vitrine).
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { query } = require('../database');
const erroNegocio = require('./erroNegocio');

const PASTA_IMAGENS = path.join(__dirname, '../../imagens');
const PASTA_PRODUTOS = path.join(PASTA_IMAGENS, 'imagensProdutos');
const PASTA_CATEGORIAS = path.join(PASTA_IMAGENS, 'imagensCategoria');
const MAX_IMAGENS_POR_PRODUTO = 10;

const pastaDoProduto = idProduto => path.join(PASTA_PRODUTOS, String(Number(idProduto)));
const arquivoDaImagem = (idProduto, idImagem, extensao = 'jpeg') => path.join(pastaDoProduto(idProduto), `${Number(idImagem)}.${extensao}`);
const urlDaImagem = (idProduto, idImagem, extensao = 'jpeg') => `/imagens/imagensProdutos/${Number(idProduto)}/${Number(idImagem)}.${extensao}`;
const arquivoDaCategoria = (idCategoria, extensao = 'jpeg') => path.join(PASTA_CATEGORIAS, `${Number(idCategoria)}.${extensao}`);

function criarPastaDoProduto(idProduto) {
    fs.mkdirSync(pastaDoProduto(idProduto), { recursive: true });
}

function removerPastaDoProduto(idProduto) {
    fs.rmSync(pastaDoProduto(idProduto), { recursive: true, force: true });
}

async function garantirEstrutura() {
    await query(`CREATE TABLE IF NOT EXISTS public.imagens (
        id_imagem SERIAL PRIMARY KEY,
        id_produto INTEGER NOT NULL REFERENCES public.produto(id_produto) ON DELETE CASCADE,
        extensao VARCHAR(5) NOT NULL DEFAULT 'jpeg',
        ordem INTEGER NOT NULL DEFAULT 0,
        criada_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await query('CREATE INDEX IF NOT EXISTS idx_imagens_produto ON public.imagens (id_produto, ordem)');

    // Foto da categoria: guarda só a extensão; o arquivo é imagens/imagensCategoria/<id_categoria>.<ext>.
    await query('ALTER TABLE public.categoria ADD COLUMN IF NOT EXISTS imagem_extensao VARCHAR(5)');

    fs.mkdirSync(PASTA_PRODUTOS, { recursive: true });
    fs.mkdirSync(PASTA_CATEGORIAS, { recursive: true });
    moverPastasDeProdutosAntigas();
    await migrarImagensAntigas();
    // O pacote do projeto pode conter as fotos nas pastas, mas não trazer
    // os INSERTs correspondentes na tabela imagens do banco restaurado.
    // Reconstrói os vínculos a partir dos nomes dos arquivos existentes.
    await sincronizarArquivosComBanco();
}

async function sincronizarArquivosComBanco() {
    // Os arquivos em disco são a fonte da verdade: o nome do arquivo é o id_imagem
    // e a pasta é o id_produto. O dump do banco pode trazer linhas com ids/extensões
    // diferentes dos arquivos, então corrige essas linhas em vez de ignorá-las.
    const produtos = await query('SELECT id_produto FROM public.produto');
    let ajustadas = 0;
    const idsEncontrados = [];

    for (const { id_produto } of produtos.rows) {
        const pasta = pastaDoProduto(id_produto);
        if (!fs.existsSync(pasta)) continue;

        const arquivos = [];
        for (const nomeArquivo of fs.readdirSync(pasta)) {
            const correspondencia = nomeArquivo.match(/^(\d+)\.(jpeg|jpg|png|webp)$/i);
            if (!correspondencia) continue;
            const idImagem = Number(correspondencia[1]);
            if (!Number.isSafeInteger(idImagem) || idImagem <= 0) continue;
            arquivos.push({ idImagem, extensao: correspondencia[2].toLowerCase() });
        }
        arquivos.sort((a, b) => a.idImagem - b.idImagem);

        for (let ordem = 0; ordem < arquivos.length; ordem++) {
            const { idImagem, extensao } = arquivos[ordem];
            idsEncontrados.push(idImagem);
            const resultado = await query(
                `INSERT INTO public.imagens (id_imagem, id_produto, extensao, ordem)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (id_imagem) DO UPDATE
                    SET id_produto = EXCLUDED.id_produto, extensao = EXCLUDED.extensao
                    WHERE public.imagens.id_produto <> EXCLUDED.id_produto OR public.imagens.extensao <> EXCLUDED.extensao
                 RETURNING id_imagem`,
                [idImagem, Number(id_produto), extensao, ordem]
            );
            if (resultado.rowCount) ajustadas++;
        }
    }

    // Remove linhas que apontam para arquivos que não existem (ficariam como imagem quebrada).
    let removidas = 0;
    const todas = await query('SELECT id_imagem, id_produto, extensao FROM public.imagens');
    for (const linha of todas.rows) {
        if (!fs.existsSync(arquivoDaImagem(linha.id_produto, linha.id_imagem, linha.extensao))) {
            await query('DELETE FROM public.imagens WHERE id_imagem = $1', [linha.id_imagem]);
            removidas++;
        }
    }

    // Garante que os próximos uploads recebam um id_imagem livre.
    await query(`SELECT setval(
        pg_get_serial_sequence('public.imagens', 'id_imagem'),
        GREATEST(COALESCE((SELECT MAX(id_imagem) FROM public.imagens), 0), 1),
        EXISTS (SELECT 1 FROM public.imagens)
    )`);

    // Fotos das categorias: imagens/imagensCategoria/<id_categoria>.<ext>
    let categorias = 0;
    const cats = await query('SELECT id_categoria, imagem_extensao FROM public.categoria');
    for (const { id_categoria, imagem_extensao } of cats.rows) {
        const extensao = ['jpeg', 'jpg', 'png', 'webp'].find(e => fs.existsSync(arquivoDaCategoria(id_categoria, e)));
        if (extensao && extensao !== imagem_extensao) {
            await query('UPDATE public.categoria SET imagem_extensao = $2 WHERE id_categoria = $1', [id_categoria, extensao]);
            categorias++;
        } else if (!extensao && imagem_extensao) {
            await query('UPDATE public.categoria SET imagem_extensao = NULL WHERE id_categoria = $1', [id_categoria]);
        }
    }

    if (ajustadas || removidas || categorias) {
        console.log(`🖼️  Imagens sincronizadas com o banco: ${ajustadas} de produto ajustada(s), ${removidas} removida(s) sem arquivo, ${categorias} categoria(s) com foto.`);
    }
}

// Versão anterior guardava imagens/<id_produto>/...; agora tudo fica dentro de imagens/imagensProdutos/.
function moverPastasDeProdutosAntigas() {
    let movidas = 0;
    for (const entrada of fs.readdirSync(PASTA_IMAGENS, { withFileTypes: true })) {
        if (!entrada.isDirectory() || !/^\d+$/.test(entrada.name)) continue;
        const origem = path.join(PASTA_IMAGENS, entrada.name);
        const destino = path.join(PASTA_PRODUTOS, entrada.name);
        if (!fs.existsSync(destino)) fs.renameSync(origem, destino);
        else {
            for (const arquivo of fs.readdirSync(origem)) fs.renameSync(path.join(origem, arquivo), path.join(destino, arquivo));
            fs.rmdirSync(origem);
        }
        movidas++;
    }
    if (movidas) console.log(`🖼️  ${movidas} pasta(s) de produto movida(s) para imagens/imagensProdutos/.`);
}

// Antes: uma única imagem por produto em imagens/<id>.jpeg. Agora: imagens/<id>/<id_imagem>.<ext> + linha em "imagens".
// Roda no início do servidor; é segura para repetir (só mexe em produto que ainda não tem linha em "imagens").
async function migrarImagensAntigas() {
    const produtos = await query(
        'SELECT id_produto FROM public.produto p WHERE NOT EXISTS (SELECT 1 FROM public.imagens i WHERE i.id_produto = p.id_produto)'
    );
    let migradas = 0;
    for (const { id_produto } of produtos.rows) {
        const extensao = ['jpeg', 'jpg', 'png'].find(e => fs.existsSync(path.join(PASTA_IMAGENS, `${id_produto}.${e}`)));
        if (!extensao) continue;
        const nova = await query(
            'INSERT INTO public.imagens (id_produto, extensao, ordem) VALUES ($1, $2, 0) RETURNING id_imagem',
            [id_produto, extensao === 'jpg' ? 'jpg' : extensao]
        );
        criarPastaDoProduto(id_produto);
        fs.renameSync(path.join(PASTA_IMAGENS, `${id_produto}.${extensao}`), arquivoDaImagem(id_produto, nova.rows[0].id_imagem, extensao));
        migradas++;
    }
    if (migradas) console.log(`🖼️  ${migradas} imagem(ns) antiga(s) movida(s) para imagens/imagensProdutos/<id_produto>/.`);
    // Produtos sem imagem também ganham a pasta, como no cadastro novo.
    const todos = await query('SELECT id_produto FROM public.produto');
    for (const { id_produto } of todos.rows) criarPastaDoProduto(id_produto);
}

// Converte o arquivo enviado para JPEG (fundo branco para PNG transparente), no máximo 1000 px no maior lado.
async function salvarImagem(client, idProduto, buffer) {
    const total = await client.query('SELECT COUNT(*)::int AS n, COALESCE(MAX(ordem), -1) + 1 AS proxima FROM public.imagens WHERE id_produto = $1', [idProduto]);
    if (total.rows[0].n >= MAX_IMAGENS_POR_PRODUTO) throw erroNegocio(`Limite de ${MAX_IMAGENS_POR_PRODUTO} imagens por produto atingido.`);
    let processada;
    try {
        processada = await sharp(buffer).rotate().flatten({ background: '#ffffff' })
            .resize(1000, 1000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    } catch (erro) {
        throw erroNegocio('Não foi possível ler uma das imagens. Envie JPEG, PNG, WEBP ou GIF válidos.');
    }
    // A linha vem primeiro: o id dela é o nome do arquivo.
    const nova = await client.query(
        'INSERT INTO public.imagens (id_produto, extensao, ordem) VALUES ($1, $2, $3) RETURNING id_imagem',
        [idProduto, 'jpeg', total.rows[0].proxima]
    );
    const idImagem = nova.rows[0].id_imagem;
    try {
        criarPastaDoProduto(idProduto);
        fs.writeFileSync(arquivoDaImagem(idProduto, idImagem), processada);
    } catch (erro) {
        await client.query('DELETE FROM public.imagens WHERE id_imagem = $1', [idImagem]);
        throw erro;
    }
    return { id_imagem: idImagem, url: urlDaImagem(idProduto, idImagem) };
}

// Foto da categoria: JPEG sem recorte (mantém a proporção original), no máximo 1920 px no maior lado. Substitui a foto anterior, se houver.
async function salvarImagemCategoria(client, idCategoria, buffer) {
    let processada;
    try {
        processada = await sharp(buffer).rotate().flatten({ background: '#ffffff' })
            .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
    } catch (erro) {
        throw erroNegocio('Não foi possível ler a imagem. Envie um JPEG, PNG, WEBP ou GIF válido.');
    }
    const atual = await client.query('SELECT imagem_extensao FROM public.categoria WHERE id_categoria = $1', [idCategoria]);
    if (!atual.rowCount) throw erroNegocio('Categoria não encontrada.');
    fs.mkdirSync(PASTA_CATEGORIAS, { recursive: true });
    fs.writeFileSync(arquivoDaCategoria(idCategoria, 'jpeg'), processada);
    const antiga = atual.rows[0].imagem_extensao;
    if (antiga && antiga !== 'jpeg') fs.rmSync(arquivoDaCategoria(idCategoria, antiga), { force: true });
    await client.query('UPDATE public.categoria SET imagem_extensao = $2 WHERE id_categoria = $1', [idCategoria, 'jpeg']);
    return `/imagens/imagensCategoria/${Number(idCategoria)}.jpeg`;
}

function removerArquivoCategoria(idCategoria, extensao) {
    if (extensao) fs.rmSync(arquivoDaCategoria(idCategoria, extensao), { force: true });
}

// Trecho de SQL que agrega as imagens de um produto (alias "pr").
const SQL_MIDIA = `
    COALESCE((SELECT json_agg(json_build_object('id_imagem', i.id_imagem, 'url', '/imagens/imagensProdutos/' || i.id_produto || '/' || i.id_imagem || '.' || i.extensao) ORDER BY i.ordem, i.id_imagem)
                FROM public.imagens i WHERE i.id_produto = pr.id_produto), '[]'::json) AS imagens`;

// Trecho de SQL com o endereço da foto da categoria (NULL se não tiver), alias "c".
const SQL_IMAGEM_CATEGORIA = `CASE WHEN c.imagem_extensao IS NULL THEN NULL
         ELSE '/imagens/imagensCategoria/' || c.id_categoria || '.' || c.imagem_extensao END AS imagem`;

module.exports = {
    PASTA_IMAGENS, PASTA_PRODUTOS, PASTA_CATEGORIAS, MAX_IMAGENS_POR_PRODUTO, SQL_MIDIA, SQL_IMAGEM_CATEGORIA,
    arquivoDaCategoria, salvarImagemCategoria, removerArquivoCategoria,
    pastaDoProduto, arquivoDaImagem, urlDaImagem, criarPastaDoProduto, removerPastaDoProduto,
    garantirEstrutura, salvarImagem
};
