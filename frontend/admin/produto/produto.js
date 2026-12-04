const URL_API = 'http://localhost:3001';
const SILHUETA_URL = `${URL_API}/imagens/silhueta.jpeg`;

let oQueEstaFazendo = '';
let produto = null;
let editavel = false;
let imagensExistentes = [];   // imagens já salvas do produto: { id_imagem, url }
let arquivosNovos = [];       // imagens escolhidas, enviadas ao clicar em Salvar
const MAX_IMAGENS = 10;
const MAX_BYTES_IMAGEM = 5 * 1024 * 1024;
bloquearAtributos(true);

async function inicializar() {
    await Promise.all([carregarUnidadesMedida(), carregarcategoria()]);
    await listar();
}

async function carregarUnidadesMedida() {
    const select = document.getElementById("selectId_unidade_medida");
    try {
        const resposta = await fetch(`${URL_API}/unidade_medida/listar`);
        const data = await resposta.json();
        if (data.sucesso) {
            select.innerHTML = '<option value="">-- Selecione uma Unidade --</option>';
            data.unidades.forEach(um => {
                select.innerHTML += `<option value="${um.id_unidade_medida}">${um.id_unidade_medida} - ${um.nome_unidade_medida}</option>`;
            });
        }
    } catch (erro) {
        select.innerHTML = '<option value="">Erro ao carregar unidades</option>';
    }
}

async function carregarcategoria() {
    const select = document.getElementById("selectId_categoria");
    try {
        const resposta = await fetch(`${URL_API}/categoria/listar`);
        const data = await resposta.json();
        if (data.sucesso) {
            select.innerHTML = '<option value="">-- Selecione uma Categoria --</option>';
            data.categorias.forEach(um => {
                select.innerHTML += `<option value="${um.id_categoria}">${um.id_categoria} - ${um.nome_categoria}</option>`;
            });
        }
    } catch (erro) {
        select.innerHTML = '<option value="">Erro ao carregar categorias</option>';
    }
}

function escapar(t) { return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- Imagens ----------
function carregarImagem() { renderGaleria(); }

function renderGaleria() {
    const principal = imagensExistentes[0] ? `${URL_API}${imagensExistentes[0].url}` : (arquivosNovos[0] ? URL.createObjectURL(arquivosNovos[0]) : SILHUETA_URL);
    document.getElementById('imgProduto').src = principal;

    const existentes = imagensExistentes.map((img, i) => `
        <div class="miniatura">
            <img src="${URL_API}${img.url}" alt="Imagem ${i + 1}">
            ${i === 0 ? '<span class="selo">Principal</span>' : ''}
            ${editavel ? `<div class="miniatura-acoes">
                ${i === 0 ? '' : `<button type="button" onclick="tornarPrincipal(${img.id_imagem})">Principal</button>`}
                <button type="button" onclick="excluirImagemSalva(${img.id_imagem})">Excluir</button></div>` : ''}
        </div>`).join('');
    const novas = arquivosNovos.map((arq, i) => `
        <div class="miniatura miniatura-nova">
            <img src="${URL.createObjectURL(arq)}" alt="Nova imagem">
            <span class="selo selo-nova">Nova</span>
            <div class="miniatura-acoes"><button type="button" onclick="removerArquivoNovo(${i})">Remover</button></div>
        </div>`).join('');
    document.getElementById('galeriaAdmin').innerHTML = existentes + novas || '<p class="sem-imagens">Nenhuma imagem cadastrada.</p>';
}

function acionarUpload() {
    if (!editavel) {
        mostrarAviso("Clique em Inserir ou Alterar primeiro para poder escolher imagens.");
        return;
    }
    document.getElementById('inputImagem').click();
}

function adicionarArquivos() {
    const input = document.getElementById('inputImagem');
    for (const arq of input.files) {
        if (!/^image\/(jpeg|png|webp|gif)$/.test(arq.type)) { mostrarAviso(`"${arq.name}" não é uma imagem válida (use JPEG, PNG, WEBP ou GIF).`); continue; }
        if (arq.size > MAX_BYTES_IMAGEM) { mostrarAviso(`"${arq.name}" passa de 5 MB.`); continue; }
        if (imagensExistentes.length + arquivosNovos.length >= MAX_IMAGENS) { mostrarAviso(`Cada produto aceita no máximo ${MAX_IMAGENS} imagens.`); break; }
        arquivosNovos.push(arq);
    }
    input.value = '';
    renderGaleria();
    if (arquivosNovos.length) mostrarAviso(`${arquivosNovos.length} imagem(ns) escolhida(s)! Clique em Salvar para concluir.`);
}

function removerArquivoNovo(i) { arquivosNovos.splice(i, 1); renderGaleria(); }

async function excluirImagemSalva(idImagem) {
    if (!confirm('Excluir esta imagem do produto?')) return;
    const id = document.getElementById('inputId_produto').value;
    try {
        const resposta = await fetch(`${URL_API}/produto/${id}/imagens/${idImagem}`, { method: 'DELETE' });
        const data = await resposta.json().catch(() => ({}));
        if (!resposta.ok || data.sucesso === false) throw new Error(data.mensagem || 'Erro ao excluir a imagem.');
        imagensExistentes = imagensExistentes.filter(i => i.id_imagem !== idImagem);
        renderGaleria();
        mostrarAviso('Imagem excluída.');
    } catch (erro) { mostrarAviso(erro.message); }
}

async function tornarPrincipal(idImagem) {
    const id = document.getElementById('inputId_produto').value;
    try {
        const resposta = await fetch(`${URL_API}/produto/${id}/imagens/${idImagem}/principal`, { method: 'PUT' });
        const data = await resposta.json().catch(() => ({}));
        if (!resposta.ok || data.sucesso === false) throw new Error(data.mensagem || 'Erro ao definir a imagem principal.');
        const escolhida = imagensExistentes.find(i => i.id_imagem === idImagem);
        imagensExistentes = [escolhida, ...imagensExistentes.filter(i => i.id_imagem !== idImagem)];
        renderGaleria();
        mostrarAviso('Imagem principal definida.');
    } catch (erro) { mostrarAviso(erro.message); }
}

async function uploadImagemParaServidor(id) {
    if (arquivosNovos.length === 0) return;
    const formData = new FormData();
    arquivosNovos.forEach(arq => formData.append('imagens', arq));
    const resposta = await fetch(`${URL_API}/produto/${id}/imagens`, { method: 'POST', body: formData });
    const data = await resposta.json().catch(() => ({}));
    if (!resposta.ok || data.sucesso === false) throw new Error(data.mensagem || 'Erro ao enviar as imagens do produto.');
    arquivosNovos = [];
}

async function procurePorChavePrimaria(chave) {
    try {
        const resposta = await fetch(`${URL_API}/produto/${chave}`);
        const data = await resposta.json();
        return data.sucesso ? data.produto : null;
    } catch (erro) {
        return null;
    }
}


async function procure() {
    const campoId = document.getElementById("inputId_produto");
    const id_produto = campoId.value;

    if (id_produto === "" || isNaN(id_produto) || !Number.isInteger(Number(id_produto))) {
        mostrarAviso("Precisa ser um número inteiro");
        return;
    }

    // Bloqueia o ID depois de clicar em Procure
    campoId.disabled = true;

    produto = await procurePorChavePrimaria(id_produto);
    oQueEstaFazendo = '';

    if (produto) {
        mostrarDadosProduto(produto);
        carregarImagem(id_produto);
        visibilidadeDosBotoes('inline', 'none', 'inline', 'inline', 'none');
        mostrarAviso("Achou no banco, pode alterar ou excluir");
    } else {
        limparAtributos();
        carregarImagem(null);
        visibilidadeDosBotoes('inline', 'inline', 'none', 'none', 'none');
        mostrarAviso("Não achou no banco, pode inserir");
    }
}



function inserir() {
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'inserindo';
    mostrarAviso("INSERINDO - Digite os atributos, escolha as imagens e clique em salvar");
}

function alterar() {
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'alterando';
    mostrarAviso("ALTERANDO - Mude os atributos ou as imagens e clique em salvar");
}

function excluir() {
    bloquearAtributos(true);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'excluindo';
    mostrarAviso("EXCLUINDO - Clique em salvar para confirmar a exclusão");
}

async function salvar() {
    let id_produto = document.getElementById("inputId_produto").value;
    const nome_produto = document.getElementById("inputNome_produto").value;
    const id_unidade_medida = document.getElementById("selectId_unidade_medida").value || null;
    const quantidade_estoque_produto = parseInt(document.getElementById("inputQuantidade_estoque_produto").value) || 0;
    const preco_unitario_produto = parseFloat(document.getElementById("inputPreco_unitario_produto").value) || 0.0;
    const id_categoria = document.getElementById("selectId_categoria").value || null;

    const dadosProduto = { id_produto, nome_produto, id_unidade_medida, quantidade_estoque_produto, preco_unitario_produto, id_categoria };

    try {
        if (oQueEstaFazendo === 'inserindo') {
            const resposta = await fetch(`${URL_API}/produto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dadosProduto)
            });
            const data = await resposta.json().catch(() => ({}));

            if (!resposta.ok || data.sucesso === false) {
                throw new Error(data.mensagem || 'Erro ao inserir o produto.');
            }

            await uploadImagemParaServidor(id_produto);
            mostrarAviso("Inserido no Banco de Dados com sucesso!");
        } else if (oQueEstaFazendo === 'alterando') {
            const resposta = await fetch(`${URL_API}/produto/${id_produto}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dadosProduto)
            });
            const data = await resposta.json().catch(() => ({}));

            if (!resposta.ok || data.sucesso === false) {
                throw new Error(data.mensagem || 'Erro ao alterar o produto.');
            }

            await uploadImagemParaServidor(id_produto);
            mostrarAviso("Alterado no Banco de Dados com sucesso!");
        } else if (oQueEstaFazendo === 'excluindo') {
            const resposta = await fetch(`${URL_API}/produto/${id_produto}`, { method: 'DELETE' });
            const data = await resposta.json().catch(() => ({}));

            if (!resposta.ok || data.sucesso === false) {
                throw new Error(data.mensagem || 'Erro ao excluir o produto.');
            }

            carregarImagem(null);
            mostrarAviso("Excluído do Banco de Dados!");
        }

        visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
        limparAtributos();
        document.getElementById("inputId_produto").value = "";
        listar();
    } catch (erro) {
        console.error("Erro ao efetuar operação no servidor:", erro);
        mostrarAviso(erro.message || "Erro ao efetuar operação no servidor.");
    }
}

async function listar() {
    try {
        const resposta = await fetch(`${URL_API}/produto/listar`);
        const data = await resposta.json();
        if (data.sucesso) {
            let texto = "";
            for (let linha of data.produtos) {
                const um = linha.id_unidade_medida ? ` [${linha.id_unidade_medida}]` : '';
                const fotos = (linha.imagens || []).length;
                texto += `${linha.id_produto} - ${escapar(linha.nome_produto)}${um} - Estoque: ${linha.quantidade_estoque_produto} - Preço: R$ ${parseFloat(linha.preco_unitario_produto).toFixed(2)} - ${fotos} imagem(ns)<br>`;
            }
            document.getElementById("outputSaida").innerHTML = texto || "Nenhum produto cadastrado.";
        }
    } catch (erro) {
        document.getElementById("outputSaida").innerHTML = "Servidor offline.";
    }
}

function cancelarOperacao() {
    limparAtributos();
    carregarImagem(null);
    bloquearAtributos(true);
    visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
    mostrarAviso("Cancelou a operação");

    document.getElementById("inputId_produto").disabled = false;
}

function mostrarAviso(mensagem) {
    document.getElementById("divAviso").innerHTML = mensagem;
}

function mostrarDadosProduto(p) {
    document.getElementById("inputId_produto").value = p.id_produto;
    document.getElementById("inputNome_produto").value = p.nome_produto;
    document.getElementById("selectId_unidade_medida").value = p.id_unidade_medida || "";
    document.getElementById("selectId_categoria").value = p.id_categoria || "";
    document.getElementById("inputQuantidade_estoque_produto").value = p.quantidade_estoque_produto;
    document.getElementById("inputPreco_unitario_produto").value = p.preco_unitario_produto;
    imagensExistentes = p.imagens || [];
    arquivosNovos = [];
    bloquearAtributos(true);
}

function limparAtributos() {
    produto = null;
    oQueEstaFazendo = '';
    document.getElementById("inputNome_produto").value = "";
    document.getElementById("selectId_unidade_medida").value = "";
    document.getElementById("selectId_categoria").value = "";
    document.getElementById("inputQuantidade_estoque_produto").value = "";
    document.getElementById("inputPreco_unitario_produto").value = "";
    document.getElementById("inputImagem").value = "";
    imagensExistentes = [];
    arquivosNovos = [];
    bloquearAtributos(true);
}

function bloquearAtributos(soLeitura) {
    editavel = !soLeitura && oQueEstaFazendo !== 'excluindo';
    renderGaleria();
    document.getElementById("inputId_produto").readOnly = !soLeitura;
    document.getElementById("inputNome_produto").readOnly = soLeitura;
    document.getElementById("selectId_unidade_medida").disabled = soLeitura;
    document.getElementById("selectId_categoria").disabled = soLeitura;
    document.getElementById("inputQuantidade_estoque_produto").readOnly = soLeitura;
    document.getElementById("inputPreco_unitario_produto").readOnly = soLeitura;
}

function visibilidadeDosBotoes(btP, btI, btA, btE, btS) {
    document.getElementById("btProcure").style.display = btP;
    document.getElementById("btInserir").style.display = btI;
    document.getElementById("btAlterar").style.display = btA;
    document.getElementById("btExcluir").style.display = btE;
    document.getElementById("btSalvar").style.display = btS;
    document.getElementById("btCancelar").style.display = btS;
}