const URL_API = 'http://localhost:3001';

let oQueEstaFazendo = '';
let promocaoAtual = null;
let produtos = [];                 // todos os produtos (para escolher)
let selecionados = new Set();      // ids dos produtos marcados
let editavel = false;
bloquearAtributos(true);

function escapar(t) { return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function formatarData(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }
function mostrarAviso(msg) { document.getElementById('divAviso').innerHTML = msg; }

function visibilidadeDosBotoes(btP, btI, btA, btE, btS) {
    document.getElementById('btProcure').style.display = btP;
    document.getElementById('btInserir').style.display = btI;
    document.getElementById('btAlterar').style.display = btA;
    document.getElementById('btExcluir').style.display = btE;
    document.getElementById('btSalvar').style.display = btS;
    document.getElementById('btCancelar').style.display = btS;
}

function bloquearAtributos(soLeitura) {
    editavel = !soLeitura;
    document.getElementById('inputId_promocao').readOnly = !soLeitura;
    ['inputNome_promocao', 'inputDescricao_promocao', 'inputDesconto', 'inputData_inicio', 'inputData_fim'].forEach(id => { document.getElementById(id).readOnly = soLeitura; });
    document.getElementById('inputAtiva').disabled = soLeitura;
    renderProdutos();
}

function limparAtributos() {
    ['inputNome_promocao', 'inputDescricao_promocao', 'inputDesconto', 'inputData_inicio', 'inputData_fim'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('inputAtiva').checked = true;
    selecionados = new Set();
    document.getElementById('buscaProduto').value = '';
    bloquearAtributos(true);
}

// ---------- lista de produtos ----------
async function carregarProdutos() {
    try {
        const r = await fetch(`${URL_API}/produto/listar`);
        const d = await r.json();
        produtos = d.produtos || [];
    } catch (erro) { console.error(erro); produtos = []; }
    renderProdutos();
}

function renderProdutos() {
    const termo = document.getElementById('buscaProduto').value.trim().toLocaleLowerCase('pt-BR');
    const lista = produtos.filter(p => !termo || p.nome_produto.toLocaleLowerCase('pt-BR').includes(termo));
    document.getElementById('listaProdutosPromocao').innerHTML = lista.length ? lista.map(p => `
        <label class="item-produto-promocao">
            <input type="checkbox" value="${p.id_produto}" ${selecionados.has(Number(p.id_produto)) ? 'checked' : ''} ${editavel ? '' : 'disabled'}>
            <span>${escapar(p.nome_produto)}</span>
            <small>R$ ${Number(p.preco_unitario_produto).toFixed(2).replace('.', ',')}</small>
        </label>`).join('') : '<span>Nenhum produto encontrado.</span>';
    document.getElementById('contadorProdutos').textContent = `${selecionados.size} produto(s) selecionado(s)`;
}

document.getElementById('buscaProduto').addEventListener('input', renderProdutos);
document.getElementById('listaProdutosPromocao').addEventListener('change', e => {
    if (e.target.type !== 'checkbox') return;
    const id = Number(e.target.value);
    if (e.target.checked) selecionados.add(id); else selecionados.delete(id);
    document.getElementById('contadorProdutos').textContent = `${selecionados.size} produto(s) selecionado(s)`;
});

// ---------- CRUD ----------
function mostrarDados(p) {
    document.getElementById('inputNome_promocao').value = p.nome_promocao;
    document.getElementById('inputDescricao_promocao').value = p.descricao_promocao || '';
    document.getElementById('inputDesconto').value = Number(p.desconto_percentual);
    document.getElementById('inputData_inicio').value = p.data_inicio;
    document.getElementById('inputData_fim').value = p.data_fim;
    document.getElementById('inputAtiva').checked = p.ativa;
    selecionados = new Set((p.produtos || []).map(x => Number(x.id_produto)));
    bloquearAtributos(true);
}

async function procure() {
    const id = document.getElementById('inputId_promocao').value.trim();
    if (!/^\d+$/.test(id) || Number(id) <= 0) return mostrarAviso('Informe um ID válido (número inteiro positivo).');
    try {
        const r = await fetch(`${URL_API}/promocao/${id}`);
        const d = await r.json();
        if (r.ok && d.sucesso) {
            promocaoAtual = d.promocao;
            mostrarDados(promocaoAtual);
            visibilidadeDosBotoes('inline', 'none', 'inline', 'inline', 'none');
            mostrarAviso('Promoção encontrada! Você pode Alterar ou Excluir.');
        } else if (r.status === 404) {
            promocaoAtual = null;
            limparAtributos();
            visibilidadeDosBotoes('inline', 'inline', 'none', 'none', 'none');
            mostrarAviso('ID disponível. Clique em Inserir para cadastrar uma nova promoção.');
        } else mostrarAviso(d.mensagem || 'Erro ao procurar a promoção.');
    } catch (erro) { mostrarAviso('Erro ao procurar a promoção. O servidor está ligado?'); }
}

function inserir() {
    oQueEstaFazendo = 'inserindo';
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    mostrarAviso('INSERINDO - Preencha os dados, marque os produtos e clique em Salvar.');
    document.getElementById('inputNome_promocao').focus();
}

function alterar() {
    oQueEstaFazendo = 'alterando';
    bloquearAtributos(false);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    mostrarAviso('ALTERANDO - Mude o que precisar e clique em Salvar.');
    document.getElementById('inputNome_promocao').focus();
}

function excluir() {
    oQueEstaFazendo = 'excluindo';
    bloquearAtributos(true);
    visibilidadeDosBotoes('none', 'none', 'none', 'none', 'inline');
    mostrarAviso('EXCLUINDO - Clique em Salvar para confirmar a exclusão desta promoção.');
}

function cancelarOperacao() {
    limparAtributos();
    document.getElementById('inputId_promocao').value = '';
    oQueEstaFazendo = '';
    visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
    mostrarAviso('Operação cancelada. Informe o ID e clique em Procure.');
}

async function salvar() {
    const id = document.getElementById('inputId_promocao').value.trim();
    const corpo = {
        id_promocao: Number(id),
        nome_promocao: document.getElementById('inputNome_promocao').value,
        descricao_promocao: document.getElementById('inputDescricao_promocao').value,
        desconto_percentual: document.getElementById('inputDesconto').value,
        data_inicio: document.getElementById('inputData_inicio').value,
        data_fim: document.getElementById('inputData_fim').value,
        ativa: document.getElementById('inputAtiva').checked,
        produtos: [...selecionados]
    };
    const opcoes = {
        inserindo: { metodo: 'POST', url: `${URL_API}/promocao` },
        alterando: { metodo: 'PUT', url: `${URL_API}/promocao/${id}` },
        excluindo: { metodo: 'DELETE', url: `${URL_API}/promocao/${id}` }
    }[oQueEstaFazendo];
    if (!opcoes) return;
    try {
        const r = await fetch(opcoes.url, {
            method: opcoes.metodo,
            headers: { 'Content-Type': 'application/json' },
            body: opcoes.metodo === 'DELETE' ? undefined : JSON.stringify(corpo)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.sucesso === false) return mostrarAviso(d.mensagem || 'Não foi possível concluir a operação.');
        mostrarAviso(d.mensagem || 'Operação concluída!');
        limparAtributos();
        document.getElementById('inputId_promocao').value = '';
        oQueEstaFazendo = '';
        visibilidadeDosBotoes('inline', 'none', 'none', 'none', 'none');
        listar();
    } catch (erro) { mostrarAviso('Erro de comunicação com o servidor.'); }
}

async function listar() {
    carregarProdutos();
    const saida = document.getElementById('outputSaida');
    try {
        const r = await fetch(`${URL_API}/promocao`);
        const d = await r.json();
        if (!r.ok) throw new Error(d.mensagem || 'Erro ao listar.');
        const rotulo = { vigente: 'Vigente', agendada: 'Agendada', encerrada: 'Encerrada', inativa: 'Inativa' };
        saida.innerHTML = d.promocoes.length ? d.promocoes.map(p => `
            <div class="promo-linha">
                <span><b>[${p.id_promocao}]</b> ${escapar(p.nome_promocao)} — <b>${Number(p.desconto_percentual).toLocaleString('pt-BR')}% OFF</b>
                    <span class="selo-promo ${p.situacao}">${rotulo[p.situacao]}</span></span>
                <small>${formatarData(p.data_inicio)} a ${formatarData(p.data_fim)} · ${p.produtos.length} produto(s): ${p.produtos.map(x => escapar(x.nome_produto)).join(', ') || '-'}</small>
            </div>`).join('') : 'Nenhuma promoção cadastrada.';
    } catch (erro) { saida.textContent = erro.message || 'Erro ao listar promoções.'; }
}
