const API_BASE_URL = 'http://localhost:3001';
const TAXA_EMBRULHO_UNIDADE = 1.50;
const JUROS_CREDITO = { 1: 0, 2: 20, 3: 30 };

let produtos = [];
let clientesLista = [];
let formasPagamento = [];
let itensPedido = [];

const dataPedido = document.getElementById('data_pedido');
const clienteSelect = document.getElementById('cliente_pessoa_cpf_pessoa');
const funcionarioSelect = document.getElementById('funcionario_pessoa_cpf_pessoa');
const produtoSelect = document.getElementById('produto_id_produto');
const quantidadeInput = document.getElementById('quantidade_produto');
const embrulharNovoItem = document.getElementById('embrulhar_novo_item');
const listaProdutosAdmin = document.getElementById('listaProdutosAdmin');
const resumoItensLista = document.getElementById('resumoItensLista');

const blocoEntrega = document.getElementById('blocoEntrega');
const nomeDestinatarioInput = document.getElementById('nome_destinatario');
const enderecoSalvoSelect = document.getElementById('endereco_salvo');
const blocoEnderecoNovoPedido = document.getElementById('blocoEnderecoNovoPedido');
const infoFreteAdmin = document.getElementById('infoFreteAdmin');
const btnCalcularFrete = document.getElementById('btnCalcularFrete');
const formEnderecoPedido = EnderecoForm.criar(document.getElementById('enderecoPedidoCampos'), { api: API_BASE_URL });
let enderecosCliente = [];   // endereços cadastrados do cliente escolhido
let freteAdmin = null;       // { taxa } em reais, do endereço escolhido; null = ainda não calculado
const labelRetirada = document.getElementById('labelRetirada');
const labelEntrega = document.getElementById('labelEntrega');

const subtotalProdutosResumo = document.getElementById('subtotalProdutosResumo');
const taxaEntregaResumo = document.getElementById('taxaEntregaResumo');
const taxaEmbrulhoResumo = document.getElementById('taxaEmbrulhoResumo');
const jurosCreditoResumo = document.getElementById('jurosCreditoResumo');
const valorTotalPedido = document.getElementById('valorTotalPedido');
const totalPago = document.getElementById('totalPago');
const valorRestante = document.getElementById('valorRestante');

const pagamentosContainer = document.getElementById('pagamentosContainer');
const messageContainer = document.getElementById('messageContainer');

window.addEventListener('DOMContentLoaded', inicializar);

document.getElementById('btnAdicionarProduto').addEventListener('click', adicionarProduto);
document.getElementById('btnAdicionarPagamento').addEventListener('click', adicionarPagamento);
document.getElementById('btnPreencherRestante').addEventListener('click', preencherValorRestante);
document.getElementById('btnSalvar').addEventListener('click', salvarPedido);
document.getElementById('btnCancelar').addEventListener('click', cancelarPedido);

document.querySelectorAll('input[name="recebimento"]').forEach(radio => {
    radio.addEventListener('change', alternarRecebimento);
});

clienteSelect.addEventListener('change', async () => {
    const cpf = clienteSelect.value;
    enderecosCliente = [];
    if (cpf && cpf !== '0') {
        const cli = clientesLista.find(c => String(c.pessoa_cpf_pessoa) === cpf);
        if (cli && !nomeDestinatarioInput.value) nomeDestinatarioInput.value = cli.nome_pessoa || '';
        try {
            const resposta = await fetch(`${API_BASE_URL}/endereco/pessoa/${cpf}`);
            const dados = await resposta.json();
            if (resposta.ok && dados.sucesso) enderecosCliente = dados.enderecos;
        } catch (erro) { console.error('Erro ao carregar endereços do cliente:', erro); }
    } else {
        nomeDestinatarioInput.value = '';
    }
    montarOpcoesEndereco();
});

function montarOpcoesEndereco() {
    enderecoSalvoSelect.innerHTML = enderecosCliente.map(e => `<option value="${e.id_endereco}">${escapeHtml(e.texto)}</option>`).join('')
        + '<option value="novo">Informar outro endereço (CEP)</option>';
    // Com endereço cadastrado, ele já vem selecionado (pode ser trocado por "outro endereço").
    enderecoSalvoSelect.value = enderecosCliente.length ? String(enderecosCliente[0].id_endereco) : 'novo';
    alternarEnderecoNovo();
}

function alternarEnderecoNovo() {
    blocoEnderecoNovoPedido.hidden = enderecoSalvoSelect.value !== 'novo';
    invalidarFrete();
    if (obterTipoRecebimento() === 'entrega' && enderecoSalvoSelect.value !== 'novo') calcularFreteAdmin(true);
}

function invalidarFrete() {
    freteAdmin = null;
    infoFreteAdmin.textContent = '';
    atualizarTotais();
}

enderecoSalvoSelect.addEventListener('change', alternarEnderecoNovo);
// Qualquer alteração no endereço digitado invalida o frete já calculado.
document.getElementById('enderecoPedidoCampos').addEventListener('input', invalidarFrete);
btnCalcularFrete.addEventListener('click', () => calcularFreteAdmin(false));

// Pede ao servidor o frete do endereço escolhido (cadastrado ou digitado).
async function calcularFreteAdmin(silencioso) {
    let url, opcoes = {};
    if (enderecoSalvoSelect.value === 'novo') {
        const dados = formEnderecoPedido.obterDados();
        if (!dados) return null;
        url = `${API_BASE_URL}/endereco/frete`;
        opcoes = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) };
    } else {
        url = `${API_BASE_URL}/endereco/pessoa/${clienteSelect.value}/${enderecoSalvoSelect.value}/frete`;
    }
    const escolhido = enderecoSalvoSelect.value;
    infoFreteAdmin.textContent = 'Calculando o frete...';
    try {
        const resposta = await fetch(url, opcoes);
        const dados = await resposta.json();
        if (escolhido !== enderecoSalvoSelect.value) return null;
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível calcular o frete.');
        freteAdmin = { taxa: Number(dados.taxa_entrega) };
        infoFreteAdmin.textContent = dados.tipo === 'fixa'
            ? `Campo Mourão: taxa fixa de ${formatarMoeda(freteAdmin.taxa)}.`
            : `${dados.descricao} (cerca de ${Number(dados.distancia_km).toLocaleString('pt-BR')} km): ${formatarMoeda(freteAdmin.taxa)}.`;
        atualizarTotais();
        return freteAdmin;
    } catch (erro) {
        freteAdmin = null; infoFreteAdmin.textContent = erro.message;
        if (!silencioso) mostrarMensagem(erro.message, 'warning');
        atualizarTotais();
        return null;
    }
}

async function inicializar() {
    const hoje = new Date();
    dataPedido.value = [
        hoje.getFullYear(),
        String(hoje.getMonth() + 1).padStart(2, '0'),
        String(hoje.getDate()).padStart(2, '0')
    ].join('-');

    try {
        await Promise.all([
            carregarProdutos(),
            carregarClientes(),
            carregarFuncionarios(),
            carregarFormasPagamento()
        ]);
    } catch (erro) {
        console.error(erro);
        mostrarMensagem('Não foi possível carregar todos os dados iniciais.', 'error');
    }

    configurarEventosPagamento(pagamentosContainer.querySelector('.pagamento-item'));
    atualizarTotais();
}

function alternarRecebimento() {
    const tipo = obterTipoRecebimento();
    const ehEntrega = tipo === 'entrega';
    blocoEntrega.hidden = !ehEntrega;
    if (ehEntrega && enderecoSalvoSelect.value !== 'novo' && !freteAdmin) calcularFreteAdmin(true);
    labelRetirada.classList.toggle('selecionada', !ehEntrega);
    labelEntrega.classList.toggle('selecionada', ehEntrega);
    atualizarTotais();
}

function obterTipoRecebimento() {
    return document.querySelector('input[name="recebimento"]:checked')?.value || 'retirada';
}

function mostrarMensagem(texto, tipo = 'info') {
    messageContainer.innerHTML = `<div class="message ${tipo}">${texto}</div>`;
    setTimeout(() => { messageContainer.innerHTML = ''; }, 4500);
}

function escapeHtml(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

async function carregarProdutos() {
    const response = await fetch(`${API_BASE_URL}/produto/listar`);
    const data = await response.json();
    if (!response.ok || !data.sucesso) throw new Error(data.mensagem || 'Erro ao carregar produtos.');

    produtos = data.produtos;
    produtoSelect.innerHTML = '<option value="">Selecione um produto</option>';
    produtos.forEach(p => {
        const option = document.createElement('option');
        option.value = p.id_produto;
        option.textContent = `${p.nome_produto} — ${p.promocao ? `${formatarMoeda(p.preco_promocional)} (promoção ${Number(p.promocao.desconto)}% off)` : formatarMoeda(p.preco_unitario_produto)} (estoque: ${p.quantidade_estoque_produto})`;
        produtoSelect.appendChild(option);
    });
}

async function carregarClientes() {
    const response = await fetch(`${API_BASE_URL}/cliente`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.mensagem || 'Erro ao carregar clientes.');

    clientesLista = Array.isArray(data) ? data : (data.clientes || []);
    clienteSelect.innerHTML = '<option value="0">Usuário 0 — Venda na loja (Sem cliente cadastrado)</option>';

    clientesLista.forEach(cliente => {
        if (String(cliente.pessoa_cpf_pessoa) === '0') return;
        const option = document.createElement('option');
        option.value = cliente.pessoa_cpf_pessoa;
        option.textContent = `${cliente.nome_pessoa || cliente.pessoa_cpf_pessoa} — CPF: ${cliente.pessoa_cpf_pessoa}`;
        clienteSelect.appendChild(option);
    });
}

async function carregarFuncionarios() {
    const response = await fetch(`${API_BASE_URL}/funcionario`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.mensagem || 'Erro ao carregar funcionários.');

    const funcionarios = data.funcionarios || [];
    funcionarioSelect.innerHTML = '<option value="">Nenhum / Não informar</option>';
    funcionarios.forEach(func => {
        const option = document.createElement('option');
        option.value = func.pessoa_cpf_pessoa;
        option.textContent = `${func.nome_pessoa || func.pessoa_cpf_pessoa} — CPF: ${func.pessoa_cpf_pessoa}`;
        funcionarioSelect.appendChild(option);
    });
}

async function carregarFormasPagamento() {
    const response = await fetch(`${API_BASE_URL}/forma_pagamento/listar`);
    const data = await response.json();
    if (!response.ok || !data.sucesso) throw new Error(data.mensagem || 'Erro ao carregar formas de pagamento.');

    formasPagamento = data.forma_pagamentos || [];
    preencherSelectFormaPagamento(pagamentosContainer.querySelector('.forma-pagamento'));
}

function preencherSelectFormaPagamento(select) {
    select.innerHTML = '<option value="">Selecione</option>';
    formasPagamento.forEach(forma => {
        const option = document.createElement('option');
        option.value = forma.id_forma_pagamento;
        option.textContent = forma.nome_forma_pagamento;
        select.appendChild(option);
    });
}

function adicionarProduto() {
    const produtoId = Number(produtoSelect.value);
    const quantidade = Number(quantidadeInput.value);
    const embrulhar = embrulharNovoItem.checked;

    if (!produtoId) return mostrarMensagem('Selecione um produto.', 'info');
    if (!Number.isInteger(quantidade) || quantidade <= 0) return mostrarMensagem('Informe uma quantidade válida.', 'warning');

    const produto = produtos.find(p => Number(p.id_produto) === produtoId);
    if (!produto) return mostrarMensagem('Produto não encontrado.', 'error');

    const itemExistente = itensPedido.find(item => item.id_produto === produtoId);
    const novaQuantidade = itemExistente ? itemExistente.quantidade + quantidade : quantidade;

    if (novaQuantidade > Number(produto.quantidade_estoque_produto)) {
        return mostrarMensagem(`Estoque insuficiente. Disponível: ${produto.quantidade_estoque_produto}.`, 'warning');
    }

    if (itemExistente) {
        itemExistente.quantidade = novaQuantidade;
        itemExistente.embrulhar = itemExistente.embrulhar || embrulhar;
    } else {
        itensPedido.push({
            id_produto: produtoId,
            nome_produto: produto.nome_produto,
            quantidade,
            preco_unitario: Number(produto.promocao && produto.preco_promocional != null ? produto.preco_promocional : produto.preco_unitario_produto),
            embrulhar
        });
    }

    produtoSelect.value = '';
    quantidadeInput.value = 1;
    embrulharNovoItem.checked = false;
    renderizarProdutos();
    atualizarTotais();
}

function renderizarProdutos() {
    if (itensPedido.length === 0) {
        listaProdutosAdmin.innerHTML = '<p class="vazio-aviso">Nenhum produto adicionado ao pedido.</p>';
        resumoItensLista.innerHTML = '';
        return;
    }

    listaProdutosAdmin.innerHTML = itensPedido.map((item, idx) => {
        const subtotal = item.quantidade * item.preco_unitario;
        return `
            <div class="item-card-admin">
                <div>
                    <strong>${escapeHtml(item.nome_produto)}</strong>
                    <small>${item.quantidade} × ${formatarMoeda(item.preco_unitario)}</small>
                </div>
                <label class="toggle-embrulho-item">
                    <input type="checkbox" data-idx="${idx}" class="chk-embrulho-item" ${item.embrulhar ? 'checked' : ''}>
                    Embrulhar (${formatarMoeda(item.quantidade * TAXA_EMBRULHO_UNIDADE)})
                </label>
                <strong>${formatarMoeda(subtotal)}</strong>
                <button type="button" class="btn-danger btn-remover-produto" data-id="${item.id_produto}">Remover</button>
            </div>
        `;
    }).join('');

    listaProdutosAdmin.querySelectorAll('.chk-embrulho-item').forEach(chk => {
        chk.addEventListener('change', e => {
            const idx = Number(e.target.dataset.idx);
            itensPedido[idx].embrulhar = e.target.checked;
            renderizarProdutos();
            atualizarTotais();
        });
    });

    listaProdutosAdmin.querySelectorAll('.btn-remover-produto').forEach(btn => {
        btn.addEventListener('click', e => {
            const id = Number(e.target.dataset.id);
            itensPedido = itensPedido.filter(i => i.id_produto !== id);
            renderizarProdutos();
            atualizarTotais();
        });
    });

    resumoItensLista.innerHTML = itensPedido.map(item => `
        <div class="resumo-item-linha">
            <span>${escapeHtml(item.nome_produto)} × ${item.quantidade} ${item.embrulhar ? '🎁' : ''}</span>
            <strong>${formatarMoeda(item.quantidade * item.preco_unitario)}</strong>
        </div>
    `).join('');
}

function calcularValores() {
    const subtotalProdutos = itensPedido.reduce((acc, item) => acc + item.quantidade * item.preco_unitario, 0);
    const unidadesEmbrulho = itensPedido.reduce((acc, item) => acc + (item.embrulhar ? item.quantidade : 0), 0);
    const taxaEmbrulho = unidadesEmbrulho * TAXA_EMBRULHO_UNIDADE;
    const taxaEntrega = obterTipoRecebimento() === 'entrega' && freteAdmin ? freteAdmin.taxa : 0;
    const subtotalComTaxas = subtotalProdutos + taxaEmbrulho + taxaEntrega;

    let somaPrincipal = 0;
    let jurosCredito = 0;

    obterPagamentos().forEach(p => {
        somaPrincipal += p.valor_principal;
        if (p.forma_pagamento_id_forma_pagamento === 2 && p.parcelas) {
            const perc = JUROS_CREDITO[p.parcelas] || 0;
            jurosCredito += Number(((p.valor_principal * perc) / 100).toFixed(2));
        }
    });

    const totalComJuros = subtotalComTaxas + jurosCredito;
    const restante = Number((subtotalComTaxas - somaPrincipal).toFixed(2));

    return { subtotalProdutos, taxaEntrega, taxaEmbrulho, jurosCredito, subtotalComTaxas, totalComJuros, somaPrincipal, restante };
}

function configurarEventosPagamento(bloco) {
    const selectForma = bloco.querySelector('.forma-pagamento');
    const inputValor = bloco.querySelector('.valor-pago');
    const campoExtra = bloco.querySelector('.campo-extra-pagamento');

    selectForma.addEventListener('change', () => {
        const idForma = Number(selectForma.value);
        campoExtra.innerHTML = '';
        campoExtra.hidden = true;

        if (idForma === 2) {
            campoExtra.hidden = false;
            campoExtra.innerHTML = `
                <label>Parcelas:</label>
                <select class="parcelas-credito">
                    <option value="1">1x (sem juros)</option>
                    <option value="2">2x (20% juros)</option>
                    <option value="3">3x (30% juros)</option>
                </select>
            `;
            campoExtra.querySelector('.parcelas-credito').addEventListener('change', atualizarTotais);
        }

        if (idForma === 1) {
            campoExtra.hidden = false;
            campoExtra.innerHTML = `
                <label>Troco para (opcional):</label>
                <input type="number" class="valor-troco" min="0.01" step="0.01" placeholder="Ex: 100,00">
            `;
            campoExtra.querySelector('.valor-troco').addEventListener('input', atualizarTotais);
        }

        atualizarTotais();
    });

    inputValor.addEventListener('input', atualizarTotais);
}

function obterPagamentos() {
    return [...pagamentosContainer.querySelectorAll('.pagamento-item')].map(item => {
        const idForma = Number(item.querySelector('.forma-pagamento').value);
        const valorPrincipal = Number(item.querySelector('.valor-pago').value) || 0;
        const parcelasEl = item.querySelector('.parcelas-credito');
        const trocoEl = item.querySelector('.valor-troco');
        const valorTroco = trocoEl && trocoEl.value ? Number(trocoEl.value) : null;

        return {
            forma_pagamento_id_forma_pagamento: idForma,
            valor_principal: valorPrincipal,
            valor_pago: valorPrincipal,
            parcelas: parcelasEl ? Number(parcelasEl.value) : null,
            precisa_troco: Boolean(valorTroco && valorTroco > 0),
            valor_troco: valorTroco
        };
    }).filter(p => p.forma_pagamento_id_forma_pagamento && p.valor_principal > 0);
}

function atualizarTotais() {
    const calc = calcularValores();
    subtotalProdutosResumo.textContent = formatarMoeda(calc.subtotalProdutos);
    taxaEntregaResumo.textContent = formatarMoeda(calc.taxaEntrega);
    taxaEmbrulhoResumo.textContent = formatarMoeda(calc.taxaEmbrulho);
    jurosCreditoResumo.textContent = formatarMoeda(calc.jurosCredito);
    valorTotalPedido.textContent = formatarMoeda(calc.totalComJuros);
    totalPago.textContent = formatarMoeda(calc.somaPrincipal);
    valorRestante.textContent = formatarMoeda(Math.max(calc.restante, 0));
}

function preencherValorRestante() {
    const calc = calcularValores();
    if (calc.restante <= 0) return;
    const inputs = [...pagamentosContainer.querySelectorAll('.valor-pago')];
    const alvo = inputs.find(i => !Number(i.value)) || inputs[inputs.length - 1];
    if (alvo) {
        alvo.value = calc.restante.toFixed(2);
        atualizarTotais();
    }
}

function adicionarPagamento() {
    const pagamento = document.createElement('div');
    pagamento.className = 'pagamento-item';
    pagamento.innerHTML = `
        <div class="form-group">
            <label>Forma de pagamento:</label>
            <select class="forma-pagamento"></select>
        </div>
        <div class="form-group">
            <label>Valor (antes dos juros):</label>
            <input type="number" class="valor-pago" min="0.01" step="0.01" placeholder="0,00">
        </div>
        <div class="form-group campo-extra-pagamento" hidden></div>
        <button type="button" class="btn-danger btn-remover-pagamento">Remover</button>
    `;

    preencherSelectFormaPagamento(pagamento.querySelector('.forma-pagamento'));
    pagamentosContainer.appendChild(pagamento);
    configurarEventosPagamento(pagamento);

    pagamento.querySelector('.btn-remover-pagamento').addEventListener('click', () => {
        pagamento.remove();
        atualizarTotais();
    });
}

async function salvarPedido() {
    const pagamentos = obterPagamentos();
    const recebimento = obterTipoRecebimento();

    if (!dataPedido.value) return mostrarMensagem('Informe a data do pedido.', 'warning');
    if (itensPedido.length === 0) return mostrarMensagem('Adicione pelo menos um produto.', 'warning');

    if (recebimento === 'entrega') {
        if (!nomeDestinatarioInput.value.trim()) {
            nomeDestinatarioInput.focus();
            return mostrarMensagem('Informe o nome da pessoa que vai receber a entrega.', 'warning');
        }
        // O frete precisa estar calculado para o endereço escolhido antes de fechar os pagamentos.
        if (!freteAdmin && !(await calcularFreteAdmin(false))) {
            return mostrarMensagem('Informe o endereço de entrega e confira o frete antes de registrar.', 'warning');
        }
    }

    // Calculado só aqui, depois do frete, para o total já incluir a taxa de entrega.
    const calc = calcularValores();
    if (pagamentos.length === 0) return mostrarMensagem('Informe pelo menos uma forma de pagamento.', 'warning');
    if (Math.abs(calc.restante) > 0.009) {
        return mostrarMensagem(`A distribuição dos pagamentos deve fechar ${formatarMoeda(calc.subtotalComTaxas)}.`, 'warning');
    }

    const payload = {
        data_pedido: dataPedido.value,
        cliente_pessoa_cpf_pessoa: clienteSelect.value || '0',
        funcionario_pessoa_cpf_pessoa: funcionarioSelect.value || null,
        recebimento,
        nome_destinatario: recebimento === 'entrega' ? nomeDestinatarioInput.value.trim() : null,
        // Endereço já cadastrado do cliente (id) ou um novo endereço digitado (qualquer cidade).
        id_endereco: recebimento === 'entrega' && enderecoSalvoSelect.value !== 'novo' ? Number(enderecoSalvoSelect.value) : null,
        endereco: recebimento === 'entrega' && enderecoSalvoSelect.value === 'novo' ? formEnderecoPedido.obterDados() : null,
        produtos: itensPedido.map(item => ({
            produto_id_produto: item.id_produto,
            quantidade: item.quantidade,
            embrulhar: item.embrulhar
        })),
        pagamentos
    };

    const btnSalvar = document.getElementById('btnSalvar');
    btnSalvar.disabled = true;
    btnSalvar.textContent = 'Registrando...';

    try {
        const response = await fetch(`${API_BASE_URL}/pedido/admin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await response.json();

        if (!response.ok || !data.sucesso) throw new Error(data.mensagem || 'Erro ao registrar pedido.');

        mostrarMensagem(`Pedido #${data.pedido.id_pedido} registrado! Código de verificação: ${data.pedido.codigo_verificacao}`, 'success');
        setTimeout(() => { window.location.href = '../pedidosRealizados/pedidosRealizados.html'; }, 1800);
    } catch (erro) {
        console.error(erro);
        mostrarMensagem(erro.message || 'Erro ao registrar pedido.', 'error');
    } finally {
        btnSalvar.disabled = false;
        btnSalvar.textContent = 'Registrar Pedido';
    }
}

function cancelarPedido() {
    if (itensPedido.length > 0 && !confirm('Cancelar o pedido? Os dados preenchidos serão perdidos.')) return;
    window.location.href = '../../menu/menu.html';
}

renderizarProdutos();
