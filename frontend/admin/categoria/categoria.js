const URL_API = 'http://localhost:3001';

const SILHUETA_URL = `${URL_API}/imagens/silhueta.jpeg`;
let oQueEstaFazendo = '';
let categoria = null;
let editavel = false;
let fotoAtual = null;     // endereço da foto já salva (ou null)
let arquivoFoto = null;   // foto escolhida, enviada ao clicar em Salvar
bloquearAtributos(true);

function escapar(t) { return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---------- Foto da categoria ----------
function renderFoto() {
    const img = document.getElementById('imgCategoria');
    img.src = arquivoFoto ? URL.createObjectURL(arquivoFoto) : (fotoAtual ? `${URL_API}${fotoAtual}?t=${Date.now()}` : SILHUETA_URL);
    document.getElementById('btRemoverFoto').style.display = editavel && fotoAtual && oQueEstaFazendo === 'alterando' ? 'inline' : 'none';
}

function acionarUpload() {
    if (!editavel) { mostrarAviso("Clique em Inserir ou Alterar primeiro para poder escolher a foto."); return; }
    document.getElementById('inputImagem').click();
}

function previewImagem() {
    const arquivo = document.getElementById('inputImagem').files[0];
    document.getElementById('inputImagem').value = '';
    if (!arquivo) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(arquivo.type)) { mostrarAviso('Escolha uma imagem JPEG, PNG, WEBP ou GIF.'); return; }
    if (arquivo.size > 5 * 1024 * 1024) { mostrarAviso('A imagem pode ter no máximo 5 MB.'); return; }
    arquivoFoto = arquivo;
    renderFoto();
    mostrarAviso('Foto escolhida! Clique em Salvar para concluir.');
}

async function enviarFoto(id) {
    if (!arquivoFoto) return;
    const formData = new FormData();
    formData.append('imagem', arquivoFoto);
    const resposta = await fetch(`${URL_API}/categoria/${id}/imagem`, { method: 'POST', body: formData });
    const data = await resposta.json().catch(() => ({}));
    if (!resposta.ok || data.sucesso === false) throw new Error(data.mensagem || 'Erro ao enviar a foto da categoria.');
    arquivoFoto = null;
}

async function removerFotoSalva() {
    if (!confirm('Remover a foto desta categoria?')) return;
    const id = document.getElementById('inputId_categoria').value.trim();
    try {
        const resposta = await fetch(`${URL_API}/categoria/${id}/imagem`, { method: 'DELETE' });
        const data = await resposta.json().catch(() => ({}));
        if (!resposta.ok || data.sucesso === false) throw new Error(data.mensagem || 'Erro ao remover a foto.');
        fotoAtual = null; arquivoFoto = null; renderFoto();
        mostrarAviso('Foto removida.'); listar();
    } catch (erro) { mostrarAviso(erro.message); }
}

async function procurePorChavePrimaria(chave) {
    try {
        const resposta = await fetch(`${URL_API}/categoria/${chave}`);
        const data = await resposta.json();
        return data.sucesso ? data.categoria : null;
    } catch (erro) {
        return null;
    }
}


async function procure() {
    const campoId = document.getElementById("inputId_categoria");
    const id_categoria = campoId.value.trim();

    if (!id_categoria || !/^\d+$/.test(id_categoria) || Number(id_categoria) <= 0) {
        mostrarAviso("O ID da categoria deve ser um número inteiro positivo.");
        return;
    }

    // Bloqueia o campo ID depois de clicar em Procure
    campoId.disabled = true;

    categoria = await procurePorChavePrimaria(id_categoria);
    oQueEstaFazendo = '';

    if (categoria) {
        mostrarDadosCategoria(categoria);
        visibilidadeDosBotoes('inline', 'none', 'inline', 'inline', 'none');
        mostrarAviso("Achou no banco, pode alterar ou excluir");
    } else {
        limparAtributos();
        visibilidadeDosBotoes('inline', 'inline', 'none', 'none', 'none');
        mostrarAviso("Não achou no banco, pode inserir");
    }
}


function inserir() {
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'inserindo';
    renderFoto();
    mostrarAviso("INSERINDO - Digite o nome, escolha a foto (opcional) e clique em salvar");
}

function alterar() {
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'alterando';
    renderFoto();
    mostrarAviso("ALTERANDO - Digite o novo nome, troque a foto (opcional) e clique em salvar");
}

function excluir() {
    bloquearAtributos(true);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    oQueEstaFazendo = 'excluindo';
    mostrarAviso("EXCLUINDO - Clique em salvar para confirmar a exclusão");
}

async function salvar() {
    const id_categoria = document.getElementById("inputId_categoria").value.trim();
    const nome_categoria = document.getElementById("inputNome_categoria").value;

    const DadosCategoria = { id_categoria, nome_categoria };

    try {
        if (oQueEstaFazendo === 'inserindo') {
            const resp = await fetch(`${URL_API}/categoria`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(DadosCategoria) });
            const data = await resp.json();
            if (!data.sucesso) return mostrarAviso(data.mensagem);
            try { await enviarFoto(id_categoria); } catch (erroFoto) { mostrarAviso(`Categoria inserida, mas a foto não foi salva: ${erroFoto.message}`); finalizarOperacao(); return; }
            mostrarAviso("Inserido no Banco de Dados com sucesso!");
        } else if (oQueEstaFazendo === 'alterando') {
            const resp = await fetch(`${URL_API}/categoria/${id_categoria}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(DadosCategoria) });
            const data = await resp.json();
            if (!data.sucesso) return mostrarAviso(data.mensagem);
            try { await enviarFoto(id_categoria); } catch (erroFoto) { mostrarAviso(`Categoria alterada, mas a foto não foi salva: ${erroFoto.message}`); finalizarOperacao(); return; }
            mostrarAviso("Alterado no Banco de Dados com sucesso!");
        } else if (oQueEstaFazendo === 'excluindo') {
            const resposta = await fetch(`${URL_API}/categoria/${id_categoria}`, { method: 'DELETE' });
            const data = await resposta.json();
            if (!data.sucesso) {
                mostrarAviso(data.mensagem || "Erro ao excluir no servidor.");
                return;
            }
            mostrarAviso("Excluído do Banco de Dados!");
        }

        finalizarOperacao();
    } catch (erro) {
        mostrarAviso("Erro ao efetuar operação no servidor.");
    }
}

function finalizarOperacao() {
    visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
    limparAtributos();
    document.getElementById("inputId_categoria").value = "";
    listar();
}

async function listar() {
    try {
        const resposta = await fetch(`${URL_API}/categoria/listar`);
        const data = await resposta.json();
        
        if (data.sucesso) {
            let texto = "";
            for (let linha of data.categorias) {
                const mini = linha.imagem ? `<img class="mini-categoria" src="${URL_API}${linha.imagem}?t=${Date.now()}" alt="">` : '';
                texto += `<div class="linha-categoria">${mini}<span><b>[${linha.id_categoria}]</b> - ${escapar(linha.nome_categoria)}</span></div>`;
            }
            document.getElementById("outputSaida").innerHTML = texto || "Nenhuma categoria cadastrada.";
        } else {
            document.getElementById("outputSaida").innerHTML = `Erro no banco: ${data.mensagem}`;
        }
    } catch (erro) {
        console.error("Erro ao listar:", erro);
        document.getElementById("outputSaida").innerHTML = "Servidor offline ou erro de conexão (CORS).";
    }
}

function cancelarOperacao() {
    limparAtributos();
    bloquearAtributos(true);
    visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
    mostrarAviso("Cancelou a operação");
    document.getElementById("inputId_categoria").disabled = false;
}

function mostrarAviso(mensagem) {
    document.getElementById("divAviso").innerHTML = mensagem;
}

function mostrarDadosCategoria(u) {
    document.getElementById("inputId_categoria").value = u.id_categoria;
    document.getElementById("inputNome_categoria").value = u.nome_categoria;
    fotoAtual = u.imagem || null;
    arquivoFoto = null;
    bloquearAtributos(true);
}

function limparAtributos() {
    categoria = null;
    oQueEstaFazendo = '';
    document.getElementById("inputNome_categoria").value = "";
    fotoAtual = null;
    arquivoFoto = null;
    bloquearAtributos(true);
}

function bloquearAtributos(soLeitura) {
    editavel = !soLeitura;
    renderFoto();
    document.getElementById("inputId_categoria").readOnly = !soLeitura;
    document.getElementById("inputNome_categoria").readOnly = soLeitura;
}

function visibilidadeDosBotoes(btP, btI, btA, btE, btS) {
    document.getElementById("btProcure").style.display = btP;
    document.getElementById("btInserir").style.display = btI;
    document.getElementById("btAlterar").style.display = btA;
    document.getElementById("btExcluir").style.display = btE;
    document.getElementById("btSalvar").style.display = btS;
    document.getElementById("btCancelar").style.display = btS;
}