const CHAVE_CARRINHO = 'carrinhoParigot';
const CHAVE_PREFERENCIAS = 'preferenciasPedidoParigot';
const DESTINO_PAGAMENTO = '../formaPagamento/formaPagamento.html';
const DESTINO_LOGIN = '../login/login.html';
const API = 'http://localhost:3001';
const TAXA_EMBRULHO_UNIDADE_CENTAVOS = 150;

const listaProdutos = document.getElementById('listaProdutos');
const quantidadeItens = document.getElementById('quantidadeItens');
const subtotal = document.getElementById('subtotal');
const taxaEntregaEl = document.getElementById('taxaEntrega');
const taxaEmbrulhoEl = document.getElementById('taxaEmbrulho');
const totalParcialEl = document.getElementById('totalParcial');
const resumoRecebimento = document.getElementById('resumoRecebimento');
const resumoEmbrulho = document.getElementById('resumoEmbrulho');
const observacaoEntrega = document.getElementById('observacaoEntrega');
const botaoContinuar = document.getElementById('continuarPagamento');
const mensagem = document.getElementById('mensagemPreferencias');
const opcoesEmbrulho = document.getElementById('opcoesEmbrulho');
const campoEndereco = document.getElementById('campoEndereco');
const listaEnderecosEntrega = document.getElementById('listaEnderecosEntrega');
const infoFrete = document.getElementById('infoFrete');
const botaoNovoEnderecoEntrega = document.getElementById('botaoNovoEnderecoEntrega');
const formNovoEndereco = document.getElementById('formNovoEndereco');
const formEndereco = EnderecoForm.criar(document.getElementById('camposNovoEndereco'), { api: API });

function lerJSON(chave, padrao) {
    try { const valor = JSON.parse(localStorage.getItem(chave) || 'null'); return valor ?? padrao; }
    catch (erro) { console.error(`Erro ao ler ${chave}:`, erro); return padrao; }
}
const carrinho = lerJSON(CHAVE_CARRINHO, []);
const preferenciasSalvas = lerJSON(CHAVE_PREFERENCIAS, null);
let enderecos = [];                 // endereços cadastrados do cliente
let idEnderecoSelecionado = null;   // endereço escolhido para a entrega
let freteAtual = null;              // { taxaCentavos, tipo, descricao } do endereço escolhido; null enquanto não calculado
let calculandoFrete = false;
function moedaCentavos(valor) { return (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function escaparHTML(valor) { return String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function recebimentoSelecionado() { return document.querySelector('input[name="recebimento"]:checked')?.value || ''; }
function idProduto(item) { return Number(item.id_produto ?? item.id ?? item.produto_id_produto); }
function mapaEmbrulhos() {
    const mapa = {};
    opcoesEmbrulho.querySelectorAll('input[data-id-produto]').forEach(input => { mapa[String(input.dataset.idProduto)] = input.checked; });
    return mapa;
}
function calcularValores() {
    const subtotalCentavos = carrinho.reduce((s, i) => s + Math.round(Number(i.preco || 0) * 100) * Math.max(0, Number(i.quantidade) || 0), 0);
    const mapa = mapaEmbrulhos();
    const unidadesEmbrulhadas = carrinho.reduce((s, item) => s + (mapa[String(idProduto(item))] ? Math.max(0, Number(item.quantidade) || 0) : 0), 0);
    const entregaCentavos = recebimentoSelecionado() === 'entrega' && freteAtual ? freteAtual.taxaCentavos : 0;
    const embrulhoCentavos = unidadesEmbrulhadas * TAXA_EMBRULHO_UNIDADE_CENTAVOS;
    return { subtotalCentavos, entregaCentavos, embrulhoCentavos, totalParcialCentavos: subtotalCentavos + entregaCentavos + embrulhoCentavos, unidadesEmbrulhadas };
}
function renderizarOpcoesEmbrulho() {
    if (!Array.isArray(carrinho) || carrinho.length === 0) { opcoesEmbrulho.innerHTML = '<p class="nota">Seu carrinho está vazio.</p>'; return; }
    const salvos = preferenciasSalvas?.embrulhos && typeof preferenciasSalvas.embrulhos === 'object' ? preferenciasSalvas.embrulhos : {};
    opcoesEmbrulho.innerHTML = carrinho.map(item => {
        const id = idProduto(item); const marcado = Boolean(salvos[String(id)]);
        return `<label class="produto-embrulho"><span class="produto-embrulho-info"><strong>${escaparHTML(item.nome || item.nome_produto || `Produto ${id}`)}</strong><small>Quantidade: ${Number(item.quantidade) || 0} · ${marcado ? moedaCentavos(Math.max(0, Number(item.quantidade)||0) * TAXA_EMBRULHO_UNIDADE_CENTAVOS) : 'Sem taxa de embrulho'}</small></span><span class="produto-embrulho-check"><input type="checkbox" data-id-produto="${id}" ${marcado ? 'checked' : ''}><span>Embrulhar · R$ 1,50/un.</span></span></label>`;
    }).join('');
    opcoesEmbrulho.querySelectorAll('input').forEach(input => input.addEventListener('change', atualizarInterface));
}
function renderizarResumo() {
    if (!Array.isArray(carrinho) || carrinho.length === 0) {
        listaProdutos.innerHTML = '<p class="nota">Seu carrinho está vazio. Volte à loja e adicione produtos.</p>';
        botaoContinuar.disabled = true; mensagem.textContent = 'Adicione produtos ao carrinho antes de continuar.'; return;
    }
    const qtd = carrinho.reduce((s, i) => s + Math.max(0, Number(i.quantidade) || 0), 0);
    const total = carrinho.reduce((s, i) => s + Math.round(Number(i.preco || 0) * 100) * Math.max(0, Number(i.quantidade) || 0), 0);
    quantidadeItens.textContent = String(qtd); subtotal.textContent = moedaCentavos(total);
    listaProdutos.innerHTML = carrinho.map(i => `<div class="produto"><span>${escaparHTML(i.nome || i.nome_produto)} × ${Number(i.quantidade)||0}</span><strong>${moedaCentavos(Math.round((Number(i.preco)||0)*100)*(Number(i.quantidade)||0))}</strong></div>`).join('');
}
function restaurarPreferencias() {
    if (preferenciasSalvas?.recebimento) {
        const input = document.querySelector(`input[name="recebimento"][value="${preferenciasSalvas.recebimento}"]`);
        if (input) input.checked = true;
    }
}
function cabecalhoAuth() { return { Authorization: `Bearer ${sessionStorage.getItem('token')}` }; }
function textoEndereco(e) {
    return `${e.rua}, ${e.numero}${e.complemento ? ` - ${e.complemento}` : ''} - ${e.bairro}, ${e.cidade}/${e.estado} - CEP ${String(e.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2')}`;
}
function enderecoSelecionado() { return enderecos.find(e => e.id_endereco === idEnderecoSelecionado) || null; }

async function carregarEnderecos() {
    if (!sessionStorage.getItem('token')) return;
    try {
        const resposta = await fetch(`${API}/endereco/meus`, { headers: cabecalhoAuth() });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível consultar seus endereços.');
        enderecos = dados.enderecos;
    } catch (erro) { console.warn(erro); mensagem.textContent = erro.message || 'Não foi possível carregar seus endereços.'; enderecos = []; }
    // Mantém o endereço já escolhido antes (ou escolhe sozinho quando só existe um).
    if (!enderecoSelecionado()) {
        const salvo = Number(preferenciasSalvas?.idEndereco);
        idEnderecoSelecionado = enderecos.find(e => e.id_endereco === salvo)?.id_endereco ?? (enderecos.length === 1 ? enderecos[0].id_endereco : null);
        freteAtual = null;
    }
    renderizarEnderecos();
    if (idEnderecoSelecionado && !freteAtual) await calcularFreteSelecionado();
}

function renderizarEnderecos() {
    if (!enderecos.length) {
        listaEnderecosEntrega.innerHTML = '<p class="nota">Você ainda não tem endereço cadastrado. Cadastre um abaixo para pedir entrega.</p>';
        if (formNovoEndereco.hidden) abrirNovoEndereco();
        return;
    }
    listaEnderecosEntrega.innerHTML = enderecos.map(e => `
        <label class="endereco-opcao ${e.id_endereco === idEnderecoSelecionado ? 'selecionada' : ''}">
            <input type="radio" name="enderecoEntrega" value="${e.id_endereco}" ${e.id_endereco === idEnderecoSelecionado ? 'checked' : ''}>
            <span><strong>${escaparHTML(e.rua)}, ${escaparHTML(e.numero)}${e.complemento ? ` - ${escaparHTML(e.complemento)}` : ''}</strong>
            <small>${escaparHTML(e.bairro)} · ${escaparHTML(e.cidade)}/${escaparHTML(e.estado)} · CEP ${escaparHTML(String(e.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2'))}</small></span>
        </label>`).join('');
}

async function calcularFreteSelecionado() {
    freteAtual = null; infoFrete.textContent = '';
    if (!idEnderecoSelecionado) { atualizarInterface(); return; }
    const id = idEnderecoSelecionado;
    calculandoFrete = true; infoFrete.textContent = 'Calculando o frete...'; atualizarInterface();
    try {
        const resposta = await fetch(`${API}/endereco/meus/${id}/frete`, { headers: cabecalhoAuth() });
        const dados = await resposta.json();
        if (id !== idEnderecoSelecionado) return; // o cliente trocou de endereço no meio do cálculo
        if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível calcular o frete.');
        freteAtual = { taxaCentavos: Math.round(Number(dados.taxa_entrega) * 100), tipo: dados.tipo, descricao: dados.descricao };
        infoFrete.textContent = dados.tipo === 'fixa'
            ? `Entrega em Campo Mourão: taxa fixa de ${moedaCentavos(freteAtual.taxaCentavos)}.`
            : `Frete calculado para ${dados.descricao.split(' - ')[0]} (cerca de ${Number(dados.distancia_km).toLocaleString('pt-BR')} km): ${moedaCentavos(freteAtual.taxaCentavos)}.`;
    } catch (erro) {
        if (id !== idEnderecoSelecionado) return;
        console.warn(erro); infoFrete.textContent = erro.message || 'Não foi possível calcular o frete.';
    } finally { if (id === idEnderecoSelecionado) { calculandoFrete = false; atualizarInterface(); } }
}

function abrirNovoEndereco() { formNovoEndereco.hidden = false; botaoNovoEnderecoEntrega.hidden = true; formEndereco.limpar(); }
function fecharNovoEndereco() { formNovoEndereco.hidden = true; botaoNovoEnderecoEntrega.hidden = false; formEndereco.limpar(); }

botaoNovoEnderecoEntrega.addEventListener('click', () => { abrirNovoEndereco(); formEndereco.focar(); });
document.getElementById('cancelarNovoEndereco').addEventListener('click', () => { if (enderecos.length) fecharNovoEndereco(); });

formNovoEndereco.addEventListener('submit', async evento => {
    evento.preventDefault();
    const dados = formEndereco.obterDados();
    if (!dados) return;
    const botao = document.getElementById('salvarNovoEndereco'); botao.disabled = true;
    try {
        const resposta = await fetch(`${API}/endereco/meus`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...cabecalhoAuth() }, body: JSON.stringify(dados) });
        const resultado = await resposta.json();
        if (!resposta.ok) throw new Error(resultado.mensagem || 'Não foi possível salvar o endereço.');
        enderecos.push(resultado.endereco);
        idEnderecoSelecionado = resultado.endereco.id_endereco; freteAtual = null;
        fecharNovoEndereco(); renderizarEnderecos();
        await calcularFreteSelecionado();
    } catch (erro) { mensagem.textContent = erro.message; }
    finally { botao.disabled = false; }
});

listaEnderecosEntrega.addEventListener('change', async evento => {
    if (evento.target.name !== 'enderecoEntrega') return;
    idEnderecoSelecionado = Number(evento.target.value);
    renderizarEnderecos();
    await calcularFreteSelecionado();
});

function atualizarInterface() {
    const recebimento = recebimentoSelecionado(); const mapa = mapaEmbrulhos();
    const valores = calcularValores();
    resumoRecebimento.textContent = recebimento === 'retirada' ? 'Retirada na loja' : recebimento === 'entrega' ? 'Entrega' : 'A escolher';
    resumoEmbrulho.textContent = valores.unidadesEmbrulhadas ? `${valores.unidadesEmbrulhadas} unidade(s)` : 'Nenhum';
    campoEndereco.hidden = recebimento !== 'entrega';
    observacaoEntrega.textContent = recebimento === 'entrega' ? 'Escolha um dos seus endereços cadastrados ou cadastre um novo, de qualquer cidade.' : recebimento === 'retirada' ? 'A loja informará os detalhes e o horário disponíveis para retirada.' : 'Selecione como deseja receber seu pedido.';
    document.querySelectorAll('.opcao').forEach(opcao => { const input = opcao.querySelector('input'); opcao.classList.toggle('selecionada', input.checked); });
    taxaEntregaEl.textContent = moedaCentavos(valores.entregaCentavos);
    taxaEmbrulhoEl.textContent = moedaCentavos(valores.embrulhoCentavos);
    totalParcialEl.textContent = moedaCentavos(valores.totalParcialCentavos);
    const logado = Boolean(sessionStorage.getItem('token'));
    // Com entrega, só avança com um endereço escolhido e o frete já calculado (sem login o botão leva ao login).
    const entregaPronta = recebimento !== 'entrega' || !logado || (Boolean(idEnderecoSelecionado) && Boolean(freteAtual) && !calculandoFrete);
    botaoContinuar.disabled = !recebimento || !entregaPronta || carrinho.length === 0;
    if (!recebimento) mensagem.textContent = 'Escolha retirada ou entrega.';
    else if (recebimento === 'entrega' && !logado) mensagem.textContent = 'Para usar entrega, entre na sua conta para escolher um endereço.';
    else if (recebimento === 'entrega' && !idEnderecoSelecionado) mensagem.textContent = enderecos.length ? 'Selecione o endereço de entrega.' : 'Cadastre um endereço para solicitar entrega.';
    else if (mensagem.textContent && /^(Escolha|Para usar|Selecione|Cadastre)/.test(mensagem.textContent)) mensagem.textContent = '';
}
document.querySelectorAll('input[name="recebimento"]').forEach(input => input.addEventListener('change', async () => {
    atualizarInterface();
    if (input.value === 'entrega' && input.checked && sessionStorage.getItem('token')) { await carregarEnderecos(); atualizarInterface(); }
}));
botaoContinuar.addEventListener('click', async () => {
    const recebimento = recebimentoSelecionado();
    if (recebimento === 'entrega' && !sessionStorage.getItem('token')) {
        sessionStorage.setItem('redirecionarAposLogin', '../entregaPresente/entregaPresente.html');
        localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify({ recebimento: 'entrega', embrulhos: mapaEmbrulhos() }));
        window.location.href = DESTINO_LOGIN; return;
    }
    atualizarInterface();
    if (botaoContinuar.disabled) return;
    const e = recebimento === 'entrega' ? enderecoSelecionado() : null;
    // O servidor recalcula o frete a partir do endereço; estes valores servem para exibir as próximas etapas.
    const preferencias = {
        recebimento,
        idEndereco: e ? e.id_endereco : null,
        enderecoEntrega: e ? textoEndereco(e) : null,
        taxaEntregaCentavos: e ? freteAtual.taxaCentavos : 0,
        embrulhos: mapaEmbrulhos(),
        atualizadoEm: new Date().toISOString()
    };
    localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(preferencias));
    window.location.href = DESTINO_PAGAMENTO;
});
restaurarPreferencias(); renderizarOpcoesEmbrulho(); renderizarResumo();
if (recebimentoSelecionado() === 'entrega' && sessionStorage.getItem('token')) carregarEnderecos().then(atualizarInterface);
atualizarInterface();
