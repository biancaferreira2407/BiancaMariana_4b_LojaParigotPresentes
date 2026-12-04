const API_ESTOQUE = 'http://localhost:3001';

const $ = id => document.getElementById(id);
const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const numero = valor => Number(valor || 0).toLocaleString('pt-BR');
const moeda = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataHora = valor => valor ? new Date(valor).toLocaleString('pt-BR') : '-';

const ROTULO_SITUACAO = { normal: 'Normal', baixo: 'Baixo', esgotado: 'Esgotado' };
const ROTULO_TIPO = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste', venda: 'Venda', devolucao: 'Devolução', cadastro: 'Cadastro', cancelamento: 'Cancelamento' };

let produtosNaTela = [];   // linhas da tabela "Posição atual"
let produtoEmEdicao = null;
let temporizadorBusca = null;

/* ---------- utilidades ---------- */
function mostrarMensagem(texto, tipo) {
    const el = $('mensagem');
    el.textContent = texto || '';
    el.className = 'mensagem' + (tipo ? ' ' + tipo : '');
}

async function requisitar(caminho, opcoes) {
    const resposta = await fetch(`${API_ESTOQUE}${caminho}`, opcoes);
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível concluir a operação.');
    return dados;
}

const enviarJson = (metodo, corpo) => ({ method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });

/* ---------- resumo (cartões) ---------- */
async function carregarResumo() {
    const { resumo } = await requisitar('/estoque/resumo');
    $('resTotalProdutos').textContent = numero(resumo.total_produtos);
    $('resTotalUnidades').textContent = numero(resumo.total_unidades);
    $('resValorEstoque').textContent = moeda(resumo.valor_estoque);
    $('resBaixos').textContent = numero(resumo.baixos);
    $('resEsgotados').textContent = numero(resumo.esgotados);
    $('resBaixos').classList.toggle('tem', resumo.baixos > 0);
    $('resEsgotados').classList.toggle('tem', resumo.esgotados > 0);
}

/* ---------- posição atual ---------- */
async function carregarCategorias() {
    try {
        const resposta = await fetch(`${API_ESTOQUE}/categoria/listar`);
        const dados = await resposta.json();
        if (dados.sucesso) {
            $('filtroCategoria').innerHTML = '<option value="">Todas as categorias</option>' +
                dados.categorias.map(c => `<option value="${escapar(c.id_categoria)}">${escapar(c.nome_categoria)}</option>`).join('');
        }
    } catch (erro) { /* o filtro por categoria é opcional */ }
}

async function carregarPosicao() {
    const corpo = $('listaPosicao');
    const params = new URLSearchParams();
    if ($('filtroBusca').value.trim()) params.set('busca', $('filtroBusca').value.trim());
    if ($('filtroSituacao').value) params.set('situacao', $('filtroSituacao').value);
    if ($('filtroCategoria').value) params.set('categoria', $('filtroCategoria').value);

    const dados = await requisitar(`/estoque/produtos?${params}`);
    produtosNaTela = dados.produtos;

    corpo.innerHTML = produtosNaTela.length ? produtosNaTela.map(p => `
        <tr>
            <td class="num">${escapar(p.id_produto)}</td>
            <td class="nome-produto">${escapar(p.nome_produto)}</td>
            <td>${escapar(p.nome_categoria || '-')}</td>
            <td class="num qtd-estoque">${numero(p.quantidade)} ${escapar(p.id_unidade_medida || '')}</td>
            <td class="num">${numero(p.estoque_minimo)}</td>
            <td><span class="selo selo-${escapar(p.situacao)}">${escapar(ROTULO_SITUACAO[p.situacao])}</span></td>
            <td class="num">${moeda(p.valor_em_estoque)}</td>
            <td><div class="acoes">
                <button type="button" class="btn-linha destaque" data-acao="movimentar" data-id="${escapar(p.id_produto)}">Movimentar</button>
                <button type="button" class="btn-linha" data-acao="minimo" data-id="${escapar(p.id_produto)}">Mínimo</button>
            </div></td>
        </tr>`).join('')
        : '<tr><td colspan="8" class="vazio">Nenhum produto encontrado com esses filtros.</td></tr>';
}

/* ---------- movimentações ---------- */
async function carregarOpcoesProduto() {
    const select = $('filtroProdutoMov');
    const escolhido = select.value;
    const dados = await requisitar('/estoque/produtos');
    const ordenados = [...dados.produtos].sort((a, b) => String(a.nome_produto).localeCompare(String(b.nome_produto), 'pt-BR'));
    select.innerHTML = '<option value="">Todos os produtos</option>' +
        ordenados.map(p => `<option value="${escapar(p.id_produto)}">${escapar(p.id_produto)} - ${escapar(p.nome_produto)}</option>`).join('');
    select.value = escolhido;
}

async function carregarMovimentacoes() {
    const corpo = $('listaMovimentacoes');
    const params = new URLSearchParams({ limite: '300' });
    if ($('filtroProdutoMov').value) params.set('id_produto', $('filtroProdutoMov').value);
    if ($('filtroTipoMov').value) params.set('tipo', $('filtroTipoMov').value);

    const dados = await requisitar(`/estoque/movimentacoes?${params}`);
    corpo.innerHTML = dados.movimentacoes.length ? dados.movimentacoes.map(m => {
        const variacao = Number(m.quantidade);
        return `
        <tr>
            <td class="num">${escapar(dataHora(m.data_hora))}</td>
            <td class="nome-produto">${escapar(m.nome_produto)}</td>
            <td><span class="selo selo-${escapar(m.tipo)}">${escapar(ROTULO_TIPO[m.tipo] || m.tipo)}</span></td>
            <td class="num ${variacao > 0 ? 'pos' : 'neg'}">${variacao > 0 ? '+' : '−'}${numero(Math.abs(variacao))}</td>
            <td class="num">${numero(m.estoque_anterior)} → ${numero(m.estoque_posterior)} ${escapar(m.id_unidade_medida || '')}</td>
            <td>${escapar(m.motivo || '-')}</td>
            <td>${escapar(m.nome_pessoa || m.cpf_pessoa || '-')}</td>
        </tr>`;
    }).join('') : '<tr><td colspan="7" class="vazio">Nenhuma movimentação registrada ainda.</td></tr>';
}

/* ---------- atualização geral ---------- */
async function atualizarTudo() {
    mostrarMensagem('');
    try {
        const tarefas = [carregarResumo(), carregarPosicao()];
        if (!$('painel-movimentacoes').hidden) tarefas.push(carregarMovimentacoes());
        await Promise.all(tarefas);
    } catch (erro) {
        mostrarMensagem(erro.message, 'erro');
    }
}

/* ---------- abas ---------- */
function mostrarAba(alvo) {
    document.querySelectorAll('.aba').forEach(aba => aba.classList.toggle('ativa', aba.dataset.alvo === alvo));
    document.querySelectorAll('.painel').forEach(painel => painel.hidden = painel.id !== `painel-${alvo}`);
    mostrarMensagem('');
    if (alvo === 'movimentacoes') {
        Promise.all([carregarOpcoesProduto(), carregarMovimentacoes()]).catch(erro => mostrarMensagem(erro.message, 'erro'));
    } else {
        carregarPosicao().catch(erro => mostrarMensagem(erro.message, 'erro'));
    }
}
document.querySelectorAll('.aba').forEach(aba => aba.addEventListener('click', () => mostrarAba(aba.dataset.alvo)));

/* ---------- filtros ---------- */
const recarregarPosicao = () => carregarPosicao().catch(erro => mostrarMensagem(erro.message, 'erro'));
$('filtroBusca').addEventListener('input', () => { clearTimeout(temporizadorBusca); temporizadorBusca = setTimeout(recarregarPosicao, 300); });
$('filtroSituacao').addEventListener('change', recarregarPosicao);
$('filtroCategoria').addEventListener('change', recarregarPosicao);
$('btnAtualizarPosicao').addEventListener('click', atualizarTudo);

const recarregarMov = () => carregarMovimentacoes().catch(erro => mostrarMensagem(erro.message, 'erro'));
$('filtroProdutoMov').addEventListener('change', recarregarMov);
$('filtroTipoMov').addEventListener('change', recarregarMov);
$('btnAtualizarMov').addEventListener('click', atualizarTudo);

function filtrarPorSituacao(situacao) {
    $('filtroBusca').value = '';
    $('filtroCategoria').value = '';
    $('filtroSituacao').value = situacao;
    mostrarAba('posicao');
}
$('cartaoBaixos').addEventListener('click', () => filtrarPorSituacao('baixo'));
$('cartaoEsgotados').addEventListener('click', () => filtrarPorSituacao('esgotado'));

/* ---------- janela: entrada / saída / ajuste ---------- */
const dlgMovimento = $('dlgMovimento');

const TEXTOS_TIPO = {
    entrada: { quantidade: 'Quantidade que entrou', motivo: 'Motivo (opcional)', ph: 'Ex.: compra do fornecedor', dica: 'Soma a quantidade ao estoque atual.' },
    saida: { quantidade: 'Quantidade que saiu', motivo: 'Motivo (obrigatório)', ph: 'Ex.: quebra, perda, uso interno', dica: 'Subtrai do estoque atual (para vendas, use os pedidos).' },
    ajuste: { quantidade: 'Quantidade contada (novo estoque)', motivo: 'Motivo (obrigatório)', ph: 'Ex.: contagem de inventário', dica: 'Define o estoque para o valor realmente contado na prateleira.' }
};

const tipoSelecionado = () => document.querySelector('input[name="tipoMov"]:checked').value;

function atualizarJanelaMovimento() {
    const tipo = tipoSelecionado();
    const textos = TEXTOS_TIPO[tipo];
    $('rotuloQuantidade').textContent = textos.quantidade;
    $('rotuloMotivo').textContent = textos.motivo;
    $('inputMotivoMov').placeholder = textos.ph;
    $('dicaTipo').textContent = textos.dica;

    const atual = Number(produtoEmEdicao.quantidade);
    const texto = $('inputQuantidadeMov').value.trim();
    const previa = $('previaMov');
    previa.textContent = '';
    if (texto === '' || !/^\d+$/.test(texto)) return;

    const q = Number(texto);
    if (tipo === 'entrada') previa.textContent = `Estoque: ${numero(atual)} → ${numero(atual + q)}`;
    else if (tipo === 'saida') previa.textContent = q > atual ? `Saída maior que o estoque disponível (${numero(atual)}).` : `Estoque: ${numero(atual)} → ${numero(atual - q)}`;
    else previa.textContent = `Estoque: ${numero(atual)} → ${numero(q)} (${q - atual >= 0 ? '+' : '−'}${numero(Math.abs(q - atual))})`;
}

function abrirMovimento(id) {
    produtoEmEdicao = produtosNaTela.find(p => String(p.id_produto) === String(id));
    if (!produtoEmEdicao) return;
    $('formMovimento').reset();
    $('erroMov').textContent = '';
    $('dlgMovProduto').textContent = `${produtoEmEdicao.id_produto} - ${produtoEmEdicao.nome_produto} · Em estoque: ${numero(produtoEmEdicao.quantidade)} ${produtoEmEdicao.id_unidade_medida || ''}`;
    atualizarJanelaMovimento();
    dlgMovimento.showModal();
    $('inputQuantidadeMov').focus();
}

document.querySelectorAll('input[name="tipoMov"]').forEach(r => r.addEventListener('change', atualizarJanelaMovimento));
$('inputQuantidadeMov').addEventListener('input', atualizarJanelaMovimento);
$('btnCancelarMov').addEventListener('click', () => dlgMovimento.close());

$('formMovimento').addEventListener('submit', async evento => {
    evento.preventDefault();
    const tipo = tipoSelecionado();
    const quantidade = $('inputQuantidadeMov').value.trim();
    const motivo = $('inputMotivoMov').value.trim();
    const erro = $('erroMov');
    erro.textContent = '';

    if (!/^\d+$/.test(quantidade) || (tipo !== 'ajuste' && Number(quantidade) === 0)) {
        erro.textContent = tipo === 'ajuste' ? 'Informe a quantidade contada (0 ou mais).' : 'Informe uma quantidade maior que zero.';
        return;
    }
    if (tipo !== 'entrada' && motivo.length < 3) { erro.textContent = 'Informe o motivo da movimentação.'; return; }

    const botao = $('btnConfirmarMov');
    botao.disabled = true;
    try {
        const dados = await requisitar('/estoque/movimentar', enviarJson('POST', {
            id_produto: produtoEmEdicao.id_produto, tipo, quantidade: Number(quantidade), motivo
        }));
        dlgMovimento.close();
        mostrarMensagem(`${produtoEmEdicao.nome_produto}: ${dados.mensagem}`, 'ok');
        const tarefas = [carregarResumo(), carregarPosicao()];
        if (!$('painel-movimentacoes').hidden) tarefas.push(carregarMovimentacoes());
        await Promise.all(tarefas);
    } catch (e) {
        erro.textContent = e.message;
    } finally {
        botao.disabled = false;
    }
});

/* ---------- janela: estoque mínimo ---------- */
const dlgMinimo = $('dlgMinimo');

function abrirMinimo(id) {
    produtoEmEdicao = produtosNaTela.find(p => String(p.id_produto) === String(id));
    if (!produtoEmEdicao) return;
    $('erroMin').textContent = '';
    $('dlgMinProduto').textContent = `${produtoEmEdicao.id_produto} - ${produtoEmEdicao.nome_produto}`;
    $('inputQuantidadeMinima').value = produtoEmEdicao.estoque_minimo;
    dlgMinimo.showModal();
    $('inputQuantidadeMinima').select();
}

$('btnCancelarMin').addEventListener('click', () => dlgMinimo.close());
$('formMinimo').addEventListener('submit', async evento => {
    evento.preventDefault();
    const valor = $('inputQuantidadeMinima').value.trim();
    if (!/^\d+$/.test(valor)) { $('erroMin').textContent = 'Informe um número inteiro (0 ou mais).'; return; }
    try {
        await requisitar(`/estoque/minimo/${produtoEmEdicao.id_produto}`, enviarJson('PUT', { estoque_minimo: Number(valor) }));
        dlgMinimo.close();
        mostrarMensagem(`Estoque mínimo de "${produtoEmEdicao.nome_produto}" atualizado para ${numero(valor)}.`, 'ok');
        await Promise.all([carregarResumo(), carregarPosicao()]);
    } catch (e) {
        $('erroMin').textContent = e.message;
    }
});

// Clicar fora da janela fecha.
[dlgMovimento, dlgMinimo].forEach(dlg => dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }));

/* ---------- ações da tabela ---------- */
$('listaPosicao').addEventListener('click', evento => {
    const botao = evento.target.closest('button[data-acao]');
    if (!botao) return;
    if (botao.dataset.acao === 'movimentar') abrirMovimento(botao.dataset.id);
    else if (botao.dataset.acao === 'minimo') abrirMinimo(botao.dataset.id);
});

/* ---------- início ---------- */
carregarCategorias();
atualizarTudo();
