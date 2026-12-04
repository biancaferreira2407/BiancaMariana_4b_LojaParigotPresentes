const API = 'http://localhost:3001';

const btnCategorias = document.getElementById('btnCategorias');
const btnPromocoes = document.getElementById('btnPromocoes');
const faixaPromocoes = document.getElementById('faixaPromocoes');
const btnContato = document.getElementById('btnContato');
const painelContato = document.getElementById('painelContato');
const listaCategorias = document.getElementById('listaCategorias');
const opcoesCategorias = document.getElementById('opcoesCategorias');
const formPesquisa = document.getElementById('formPesquisa');
const campoPesquisa = document.getElementById('buscarProduto');
const gradeProdutos = document.getElementById('gradeProdutos');
const quantidadeProdutos = document.getElementById('quantidadeProdutos');
const modalProduto = document.getElementById('modalProduto');
const conteudoModalProduto = document.getElementById('conteudoModalProduto');
const modalSobreLoja = document.getElementById('modalSobreLoja');
const abrirSobreLoja = document.getElementById('abrirSobreLoja');
abrirSobreLoja.addEventListener('click', evento => { evento.preventDefault(); modalSobreLoja.hidden = false; });
modalSobreLoja.querySelectorAll('[data-fechar-sobre]').forEach(el => el.addEventListener('click', () => { modalSobreLoja.hidden = true; }));
document.addEventListener('keydown', evento => { if (evento.key === 'Escape') modalSobreLoja.hidden = true; });

const botaoLogin = document.getElementById('botaoLogin');
const botaoConta = document.getElementById('botaoConta');

const btnConta = document.getElementById('btnConta');
const painelConta = document.getElementById('painelConta');
const botaoSair = document.getElementById('botaoSair');
const contadorCarrinho = document.getElementById('contadorCarrinho');
const linkCarrinho = document.querySelector('.botao-carrinho');

function clienteLogado() {
    return Boolean(sessionStorage.getItem('token')) && sessionStorage.getItem('perfil') === 'cliente';
}

function fecharMenuConta() {
    painelConta.hidden = true;
    btnConta.setAttribute('aria-expanded', 'false');
}

function atualizarCabecalhoLogin() {
    const logado = clienteLogado();
    botaoLogin.style.display = logado ? 'none' : 'flex';
    botaoConta.hidden = !logado;
    document.getElementById('botaoNotificacoes').style.display = logado ? '' : 'none';
    if (!logado) fecharMenuConta();
    else atualizarContadorNotificacoes();
}

// Bolinha do sino: quantas notificações estão esperando uma resposta do cliente.
async function atualizarContadorNotificacoes() {
    const contador = document.getElementById('contadorNotificacoes');
    try {
        const resposta = await fetch(`${API}/pedido/minhas-notificacoes`, { headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` } });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) return;
        contador.textContent = dados.pendentes > 99 ? '99+' : String(dados.pendentes);
        contador.hidden = dados.pendentes <= 0;
    } catch (erro) { /* servidor offline: tenta de novo no próximo ciclo */ }
}
setInterval(() => { if (clienteLogado() && !document.hidden) atualizarContadorNotificacoes(); }, 60000);

atualizarCabecalhoLogin();

// Quem também é funcionário vê "Entrar como admin" no menu da conta.
if (window.TrocarPerfil) {
    TrocarPerfil.iniciar({ botao: document.getElementById('botaoTrocarPerfil'), perfilAtual: 'cliente', destino: '../../admin/menu/menu.html' });
}

let produtos = [];
let categorias = [];
let unidades = [];
let categoriaSelecionada = 'todas';
let somentePromocoes = false;   // seção Promoções ligada
let promocoesVigentes = [];
let produtoSelecionado = null;
let quantidadeSelecionada = 1;
const CHAVE_CARRINHO = 'carrinhoParigot';
let carrinho = carregarCarrinhoSalvo();

function carregarCarrinhoSalvo() {
    try {
        const dados = JSON.parse(localStorage.getItem(CHAVE_CARRINHO) || '[]');
        return Array.isArray(dados) ? dados : [];
    } catch (erro) {
        console.error('Erro ao recuperar carrinho:', erro);
        return [];
    }
}

function salvarCarrinhoSalvo() {
    localStorage.setItem(CHAVE_CARRINHO, JSON.stringify(carrinho));
    atualizarContadorCarrinho();
}

function atualizarContadorCarrinho() {
    const total = carrinho.reduce((soma, item) => soma + Number(item.quantidade || 0), 0);
    contadorCarrinho.textContent = total > 99 ? '99+' : String(total);
    contadorCarrinho.hidden = total <= 0;
    linkCarrinho.setAttribute('aria-label', total > 0
        ? `Carrinho de compras, ${total} ${total === 1 ? 'item' : 'itens'}`
        : 'Carrinho de compras');
}

function sincronizarCarrinho() {
    carrinho = carregarCarrinhoSalvo();
    atualizarContadorCarrinho();
}

window.addEventListener('storage', evento => {
    if (evento.key === CHAVE_CARRINHO || evento.key === null) sincronizarCarrinho();
});
window.addEventListener('pageshow', () => {
    sincronizarCarrinho();
    atualizarCabecalhoLogin();
});
window.addEventListener('focus', sincronizarCarrinho);
atualizarContadorCarrinho();

// As imagens são servidas pelo backend (porta 3001). Usar URL absoluta evita
// que o navegador procure a pasta "imagens" dentro da rota atual do frontend.
const IMAGEM_PADRAO = `${API}/imagens/silhueta.jpeg`;

// Converte os formatos de caminho retornados pelo banco em uma URL acessível.
function urlImagem(valor) {
    if (!valor) return IMAGEM_PADRAO;

    const caminho = String(valor).trim();
    if (!caminho) return IMAGEM_PADRAO;

    // Mantém URLs completas e transforma caminhos relativos em caminhos do backend.
    if (/^https?:\/\//i.test(caminho)) return caminho;
    if (caminho.startsWith('/')) return `${API}${caminho}`;
    if (caminho.startsWith('imagens/')) return `${API}/${caminho}`;
    return `${API}/imagens/${caminho.replace(/^\.\//, '')}`;
}

// Imagem que não carrega (ou produto sem imagem): mostra a silhueta.
function imagemPadrao(img) {
    if (img.dataset.tentouPadrao === 'true') return;
    img.dataset.tentouPadrao = 'true';
    img.onerror = null;
    img.src = IMAGEM_PADRAO;
}

// As categorias agora ficam sempre visíveis em uma faixa horizontal.
btnCategorias.addEventListener('click', () => {
    listaCategorias.hidden = false;
});

btnContato.addEventListener('click', () => {
    const aberto = btnContato.getAttribute('aria-expanded') === 'true';

    btnContato.setAttribute('aria-expanded', String(!aberto));
    painelContato.hidden = aberto;
});

btnConta.addEventListener('click', () => {
    const aberto = btnConta.getAttribute('aria-expanded') === 'true';
    btnConta.setAttribute('aria-expanded', String(!aberto));
    painelConta.hidden = aberto;
});

botaoSair.addEventListener('click', () => {
    if (window.Sessao) window.Sessao.encerrar(); // apaga o cookie de sessão no servidor
    sessionStorage.clear();
    atualizarCabecalhoLogin();
    secaoHistorico.hidden = true;
    secaoProdutos.hidden = false;
});

document.addEventListener('click', (evento) => {
    if (!evento.target.closest('.menu-conta')) fecharMenuConta();

    if (evento.target.closest('[data-fechar-modal]')) fecharModal();

    if (!evento.target.closest('.menu-contato')) {
        painelContato.hidden = true;
        btnContato.setAttribute('aria-expanded', 'false');
    }
});

document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') {
        if (fecharCardAvaliacao()) return;
        fecharMenuConta();
        painelContato.hidden = true;
        btnContato.setAttribute('aria-expanded', 'false');
        fecharModal();
    }
});

async function carregarCategorias() {
    try {
        const resposta = await fetch(`${API}/categoria/listar`);
        if (!resposta.ok) throw new Error('Falha ao carregar categorias');
        const dados = await resposta.json();
        categorias = dados.categorias || [];
        renderizarCategorias();
    } catch (erro) {
        console.error(erro);
        opcoesCategorias.innerHTML = '<span class="estado-categorias">Não foi possível carregar. Verifique se o servidor está ligado.</span>';
    }
}

function iconeCategoria(nome) {
    const texto = normalizarTexto(nome);
    const icones = [
        { termos: ['todas'], svg: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>' },
        { termos: ['vestimenta', 'roupa'], svg: '<path d="m8 4 4 2 4-2 4 3-2 5-2-1v9H8v-9l-2 1-2-5 4-3Z"/>' },
        { termos: ['acessorio'], svg: '<circle cx="12" cy="12" r="7"/><path d="M12 5V2m0 20v-3M5 12H2m20 0h-3"/>' },
        { termos: ['papelaria'], svg: '<path d="M5 3h11l3 3v15H5z"/><path d="M14 3v5h5M8 12h8M8 16h8"/>' },
        { termos: ['louca', 'caneca', 'cozinha'], svg: '<path d="M5 7h12v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7Z"/><path d="M17 9h2a2 2 0 0 1 0 4h-2M8 3v2m4-2v2"/>' },
        { termos: ['decoracao'], svg: '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8m0-12.8L5.6 18.4"/><circle cx="12" cy="12" r="4"/>' },
        { termos: ['pelucia'], svg: '<circle cx="12" cy="12" r="6"/><circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M9 13h.01M15 13h.01M10 16q2 2 4 0"/>' },
        { termos: ['bolsa', 'mochila'], svg: '<path d="M5 9h14l1 12H4L5 9Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>' },
        { termos: ['colecion'], svg: '<path d="m12 3 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8L12 3Z"/>' },
        { termos: ['perfum'], svg: '<path d="M9 3h6v3H9zM8 6h8l2 4v10H6V10l2-4Z"/><path d="M10 13h4"/>' }
    ];
    const encontrado = icones.find(item => item.termos.some(t => texto.includes(t)));
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${(encontrado || icones[0]).svg}</svg>`;
}

function renderizarCategorias() {
    const opcoes = [{ id: 'todas', nome: 'Todas' }, ...categorias.map(c => ({ id: String(c.id_categoria), nome: c.nome_categoria }))];
    opcoesCategorias.innerHTML = opcoes.map(c => `
        <button type="button" data-categoria="${escaparHTML(c.id)}" class="${String(categoriaSelecionada) === String(c.id) ? 'categoria-ativa' : ''}">
            <span class="icone-categoria">${iconeCategoria(c.nome)}</span>
            <span class="nome-categoria">${escaparHTML(c.nome)}</span>
        </button>
    `).join('');
    opcoesCategorias.querySelectorAll('button').forEach(botao => {
        botao.addEventListener('click', () => {
            categoriaSelecionada = botao.dataset.categoria;
            definirModoPromocoes(false);
            campoPesquisa.value = '';
            renderizarCategorias();
            renderizarProdutos();
        });
    });
}

async function carregarProdutos() {
    try {
        const [resProdutos, resUnidades] = await Promise.all([
            fetch(`${API}/produto/listar`),
            fetch(`${API}/unidade_medida/listar`)
        ]);
        if (!resProdutos.ok) throw new Error('Falha ao carregar produtos');
        const dadosProdutos = await resProdutos.json();
        produtos = dadosProdutos.produtos || [];
        if (resUnidades.ok) {
            const dadosUnidades = await resUnidades.json();
            unidades = dadosUnidades.unidades || [];
        }
        renderizarProdutos();
    } catch (erro) {
        console.error(erro);
        gradeProdutos.innerHTML = '<p class="estado-produtos">Não foi possível carregar os produtos. Confira se o servidor e o banco de dados estão funcionando.</p>';
    }
}

function obterNomeCategoria(id) {
    const categoria = categorias.find(c => String(c.id_categoria) === String(id));
    return categoria ? categoria.nome_categoria : 'Não informada';
}

function obterNomeUnidade(id) {
    const unidade = unidades.find(u => String(u.id_unidade_medida) === String(id));
    return unidade ? unidade.nome_unidade_medida : (id || 'Não informada');
}

// Imagem principal = primeira da lista (menor "ordem").
// O PostgreSQL normalmente entrega "imagens" como array JSON; o tratamento
// abaixo também aceita texto JSON e nomes de campo usados em versões antigas.
function obterListaImagens(produto) {
    let lista = produto?.imagens ?? [];
    if (typeof lista === 'string') {
        try { lista = JSON.parse(lista); } catch { lista = []; }
    }
    if (!Array.isArray(lista)) lista = [];
    return lista;
}

function obterImagem(produto) {
    const principal = obterListaImagens(produto)[0];
    const caminho = principal?.url || principal?.caminho || principal?.imagem || principal?.url_imagem
        || produto?.imagem || produto?.imagem_produto || produto?.url_imagem;
    return urlImagem(caminho);
}

function formatarPreco(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Preço não informado';
}

function precoEfetivo(produto) {
    return Number(produto.promocao && produto.preco_promocional != null ? produto.preco_promocional : produto.preco_unitario_produto);
}

function formatarDesconto(valor, curto = false) {
    return `${Number(valor).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}${curto ? '%' : '%'}`;
}

// Preço normal ou, em promoção, o preço antigo riscado + o novo.
function blocoPreco(produto, classe) {
    if (!produto.promocao) return `<span class="${classe}">${formatarPreco(produto.preco_unitario_produto)}</span>`;
    return `<span class="${classe} preco-promocional"><s class="preco-antigo">${formatarPreco(produto.preco_unitario_produto)}</s> ${formatarPreco(precoEfetivo(produto))}</span>`;
}

async function carregarPromocoes() {
    try {
        const resposta = await fetch(`${API}/promocao/vigentes`);
        if (!resposta.ok) throw new Error('Falha ao carregar promoções');
        promocoesVigentes = (await resposta.json()).promocoes || [];
    } catch (erro) { console.error(erro); promocoesVigentes = []; }
    renderizarFaixaPromocoes();
}

function renderizarFaixaPromocoes() {
    faixaPromocoes.hidden = !somentePromocoes || !promocoesVigentes.length;
    faixaPromocoes.innerHTML = promocoesVigentes.map(p => `
        <div class="cartao-promocao">
            <strong>${escaparHTML(p.nome_promocao)} <span class="percentual-promocao">${formatarDesconto(p.desconto_percentual)} OFF</span></strong>
            ${p.descricao_promocao ? `<span>${escaparHTML(p.descricao_promocao)}</span>` : ''}
            <small>Válida até ${escaparHTML(p.data_fim.split('-').reverse().join('/'))}</small>
        </div>`).join('');
}

function definirModoPromocoes(ligado) {
    somentePromocoes = ligado;
    btnPromocoes.setAttribute('aria-pressed', String(ligado));
    btnPromocoes.classList.toggle('navegacao-ativa', ligado);
    renderizarFaixaPromocoes();
}

btnPromocoes.addEventListener('click', () => {
    secaoHistorico.hidden = true;
    secaoProdutos.hidden = false;
    categoriaSelecionada = 'todas';
    campoPesquisa.value = '';
    definirModoPromocoes(true);
    renderizarCategorias();
    renderizarProdutos();
    secaoProdutos.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function normalizarTexto(valor) {
    return String(valor ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR');
}

function renderizarProdutos() {
    const termo = normalizarTexto(campoPesquisa.value.trim());
    const filtrados = produtos.filter(produto => {
        const correspondeCategoria = categoriaSelecionada === 'todas' || String(produto.id_categoria) === String(categoriaSelecionada);
        const correspondeBusca = !termo || normalizarTexto(produto.nome_produto).includes(termo);
        const correspondePromocao = !somentePromocoes || Boolean(produto.promocao);
        return correspondeCategoria && correspondeBusca && correspondePromocao;
    });

    quantidadeProdutos.textContent = `${filtrados.length} ${filtrados.length === 1 ? 'produto' : 'produtos'}`;
    if (!filtrados.length) {
        gradeProdutos.innerHTML = somentePromocoes && !termo ? '<p class="estado-produtos">Nenhuma promoção vigente no momento. Volte em breve!</p>' : '<p class="estado-produtos">Nenhum produto encontrado nesta seleção.</p>';
        return;
    }

    gradeProdutos.innerHTML = filtrados.map(produto => {
        const semEstoque = estoqueDoProduto(produto) <= 0;
        return `
        <button class="card-produto${semEstoque ? ' esgotado' : ''}" type="button" data-produto="${escaparHTML(produto.id_produto)}" ${semEstoque ? 'aria-disabled="true" tabindex="-1"' : ''} aria-label="${semEstoque ? `${escaparHTML(produto.nome_produto)} — produto esgotado` : `Ver detalhes de ${escaparHTML(produto.nome_produto)}`}">
            <span class="imagem-card"><img src="${obterImagem(produto)}" alt="${escaparHTML(produto.nome_produto)}" loading="lazy" onerror="imagemPadrao(this)">${semEstoque ? '<span class="selo-esgotado">Esgotado</span>' : ''}${produto.promocao ? `<span class="selo-promocao">-${formatarDesconto(produto.promocao.desconto, true)}</span>` : ''}</span>
            <span class="informacoes-card">
                <strong>${escaparHTML(produto.nome_produto)}</strong>
                ${blocoPreco(produto, 'preco-card')}
                <span class="avaliacao-resumo" aria-label="Avaliação média">${Number(produto.qtd_avaliacoes || 0) ? `★ ${Number(produto.media_avaliacao).toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:2})} ` : 'Ainda sem avaliações'}</span>
            </span>
        </button>`;
    }).join('');

    gradeProdutos.querySelectorAll('.card-produto:not(.esgotado)').forEach(card => {
        card.addEventListener('click', () => abrirDetalhes(card.dataset.produto));
    });
}

function abrirDetalhes(id) {
    produtoSelecionado = produtos.find(p => String(p.id_produto) === String(id));
    if (!produtoSelecionado) return;
    quantidadeSelecionada = 1;
    const p = produtoSelecionado;
    conteudoModalProduto.innerHTML = `
        <div class="detalhes-produto">
            <div class="galeria-detalhe">
                <div class="imagem-detalhe"><img id="imagemPrincipalDetalhe" src="${obterImagem(p)}" alt="${escaparHTML(p.nome_produto)}" onerror="imagemPadrao(this)"></div>
                ${obterListaImagens(p).length > 1 ? `<div class="miniaturas-detalhe">${obterListaImagens(p).map((img, i) => { const url = urlImagem(img?.url || img?.caminho || img?.imagem || img?.url_imagem); return `<button type="button" class="miniatura-detalhe${i === 0 ? ' ativa' : ''}" data-url="${escaparHTML(url)}" aria-label="Ver imagem ${i + 1}"><img src="${escaparHTML(url)}" alt="" onerror="imagemPadrao(this)"></button>`; }).join('')}</div>` : ''}
            </div>
            <div class="dados-detalhe">
                <p class="categoria-detalhe">${escaparHTML(obterNomeCategoria(p.id_categoria))}</p>
                <h2 id="modalNomeProduto">${escaparHTML(p.nome_produto)}</h2>
                <p><strong>Unidade de medida:</strong> ${escaparHTML(obterNomeUnidade(p.id_unidade_medida))}</p>
                <p><strong>Categoria:</strong> ${escaparHTML(obterNomeCategoria(p.id_categoria))}</p>
                ${p.promocao ? `<p class="promo-detalhe">🔥 ${escaparHTML(p.promocao.nome)} · ${formatarDesconto(p.promocao.desconto)} de desconto</p>` : ''}${blocoPreco(p, 'preco-detalhe')}
                <p class="avaliacao-detalhe">${Number(p.qtd_avaliacoes || 0) ? `★ ${Number(p.media_avaliacao).toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:2})} de 5 ` : 'Este produto ainda não recebeu avaliações.'}</p>
                ${clienteLogado()
                    ? '<div class="area-avaliar"><button type="button" class="botao-avaliar" id="abrirAvaliacao">★ Avaliar este produto</button></div>'
                    : ''}
                <div class="controle-quantidade">
                    <span>Quantidade</span>
                    <div class="seletor-quantidade">
                        <button type="button" id="diminuirQuantidade" aria-label="Diminuir quantidade">−</button>
                        <output id="valorQuantidade">1</output>
                        <button type="button" id="aumentarQuantidade" aria-label="Aumentar quantidade">+</button>
                    </div>
                </div>
                <p class="categoria-detalhe">${estoqueDoProduto(p) > 0 ? `${estoqueDoProduto(p)} em estoque` : 'Produto sem estoque'}</p>
                <button class="adicionar-carrinho" type="button" id="adicionarCarrinho" ${estoqueDoProduto(p) > 0 ? '' : 'disabled'}>${estoqueDoProduto(p) > 0 ? 'Adicionar ao carrinho' : 'Indisponível'}</button>
                <p class="mensagem-carrinho" id="mensagemCarrinho" aria-live="polite"></p>
            </div>
        </div>
    `;
    modalProduto.hidden = false;
    document.body.classList.add('modal-aberto');
    document.getElementById('diminuirQuantidade').addEventListener('click', () => alterarQuantidade(-1));
    document.getElementById('aumentarQuantidade').addEventListener('click', () => alterarQuantidade(1));
    document.getElementById('adicionarCarrinho').addEventListener('click', adicionarAoCarrinho);
    conteudoModalProduto.querySelectorAll('.miniatura-detalhe').forEach(botao => botao.addEventListener('click', () => {
        document.getElementById('imagemPrincipalDetalhe').src = botao.dataset.url;
        conteudoModalProduto.querySelectorAll('.miniatura-detalhe').forEach(b => b.classList.toggle('ativa', b === botao));
    }));
    const abrirAvaliacao = document.getElementById('abrirAvaliacao');
    if (abrirAvaliacao) abrirAvaliacao.addEventListener('click', abrirCardAvaliacao);
}

const descricoesNota = { 1: 'Ruim', 2: 'Regular', 3: 'Bom', 4: 'Muito bom', 5: 'Excelente' };

function abrirCardAvaliacao() {
    if (!produtoSelecionado) return;
    fecharCardAvaliacao();
    const card = document.createElement('div');
    card.className = 'modal-avaliacao';
    card.id = 'cardAvaliacao';
    card.innerHTML = `
        <div class="fundo-modal" data-fechar-card></div>
        <section class="card-avaliacao" role="dialog" aria-modal="true" aria-labelledby="tituloCardAvaliacao">
            <button class="fechar-modal" type="button" aria-label="Fechar avaliação" data-fechar-card>&times;</button>
            <h3 id="tituloCardAvaliacao">Avalie este produto</h3>
            <p class="card-avaliacao-produto">${escaparHTML(produtoSelecionado.nome_produto)}</p>
            <div class="estrelas-avaliacao" id="notaProduto" role="radiogroup" aria-label="Sua avaliação em estrelas">
                ${[5,4,3,2,1].map(n => `<input type="radio" name="notaProduto" id="estrela${n}" value="${n}"><label for="estrela${n}" title="${n} ${n === 1 ? 'estrela' : 'estrelas'}" aria-label="${n} ${n === 1 ? 'estrela' : 'estrelas'}">★</label>`).join('')}
            </div>
            <p class="texto-nota-estrelas" id="textoNotaEstrelas">Clique nas estrelas para avaliar</p>
            <label class="rotulo-avaliacao" for="textoComentarioProduto">Seu comentário</label>
            <textarea id="textoComentarioProduto" maxlength="1500" rows="4" placeholder="Conte o que achou do produto..."></textarea>
            <div class="acoes-card-avaliacao">
                <button type="button" class="botao-cancelar-avaliacao" data-fechar-card>Cancelar</button>
                <button type="button" class="botao-enviar-avaliacao" id="enviarAvaliacao">Enviar avaliação</button>
            </div>
            <p id="mensagemAvaliacao" role="status" aria-live="polite"></p>
        </section>
    `;
    document.body.appendChild(card);
    card.addEventListener('click', evento => { if (evento.target.closest('[data-fechar-card]')) fecharCardAvaliacao(); });
    card.querySelectorAll('input[name="notaProduto"]').forEach(radio => {
        radio.addEventListener('change', () => {
            document.getElementById('textoNotaEstrelas').textContent = `${radio.value} de 5 — ${descricoesNota[radio.value]}`;
        });
    });
    document.getElementById('enviarAvaliacao').addEventListener('click', enviarComentarioProduto);
}

function fecharCardAvaliacao() {
    const card = document.getElementById('cardAvaliacao');
    if (!card) return false;
    card.remove();
    return true;
}

async function enviarComentarioProduto() {
    const notaMarcada = document.querySelector('input[name="notaProduto"]:checked');
    const texto = document.getElementById('textoComentarioProduto');
    const mensagem = document.getElementById('mensagemAvaliacao');
    const botao = document.getElementById('enviarAvaliacao');
    if (!notaMarcada) { mensagem.textContent = 'Clique em uma das estrelas para dar sua nota.'; return; }
    if (!texto.value.trim()) { mensagem.textContent = 'Escreva um comentário antes de enviar.'; return; }
    botao.disabled = true;
    try {
        const resposta = await fetch(`${API}/comentario`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${sessionStorage.getItem('token')}` },
            body: JSON.stringify({ id_produto: produtoSelecionado.id_produto, avaliacao: Number(notaMarcada.value), texto_comentario: texto.value.trim() })
        });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível enviar sua avaliação.');
        mensagem.textContent = 'Avaliação enviada! Obrigado por avaliar.';
        mensagem.classList.add('sucesso');
        const idAtual = produtoSelecionado.id_produto;
        await carregarProdutos();
        setTimeout(() => {
            fecharCardAvaliacao();
            if (!modalProduto.hidden) abrirDetalhes(idAtual);
        }, 1200);
    } catch (erro) { mensagem.textContent = erro.message; botao.disabled = false; }
}

function estoqueDoProduto(produto) {
    const estoque = Number(produto?.quantidade_estoque_produto);
    return Number.isFinite(estoque) ? Math.max(0, estoque) : 0;
}

function disponivelParaAdicionar(produto) {
    const noCarrinho = carrinho.find(item => String(item.id_produto) === String(produto.id_produto));
    return Math.max(0, estoqueDoProduto(produto) - (noCarrinho ? Number(noCarrinho.quantidade) : 0));
}

function alterarQuantidade(delta) {
    const limite = Math.max(1, disponivelParaAdicionar(produtoSelecionado));
    quantidadeSelecionada = Math.min(limite, Math.max(1, quantidadeSelecionada + delta));
    document.getElementById('valorQuantidade').textContent = quantidadeSelecionada;
}

function adicionarAoCarrinho() {
    const mensagemCarrinho = document.getElementById('mensagemCarrinho');
    const disponivel = disponivelParaAdicionar(produtoSelecionado);

    if (estoqueDoProduto(produtoSelecionado) <= 0) {
        mensagemCarrinho.textContent = 'Produto sem estoque no momento.';
        return;
    }
    if (disponivel <= 0) {
        mensagemCarrinho.textContent = 'Você já colocou no carrinho todo o estoque disponível deste produto.';
        return;
    }

    const quantidade = Math.min(quantidadeSelecionada, disponivel);
    const existente = carrinho.find(item => String(item.id_produto) === String(produtoSelecionado.id_produto));
    if (existente) {
        existente.quantidade += quantidade;
        existente.estoque = estoqueDoProduto(produtoSelecionado);
    } else carrinho.push({
        id_produto: produtoSelecionado.id_produto,
        nome: produtoSelecionado.nome_produto,
        preco: precoEfetivo(produtoSelecionado),
        quantidade,
        estoque: estoqueDoProduto(produtoSelecionado),
        imagem: obterImagem(produtoSelecionado)
    });
    salvarCarrinhoSalvo();
    mensagemCarrinho.textContent = quantidade < quantidadeSelecionada
        ? `Adicionamos ${quantidade} unidade(s): é o máximo disponível em estoque.`
        : 'Produto adicionado ao carrinho!';
    quantidadeSelecionada = 1;
    document.getElementById('valorQuantidade').textContent = quantidadeSelecionada;
}

function fecharModal() {
    modalProduto.hidden = true;
    document.body.classList.remove('modal-aberto');
}

function formatarDataBR(valor) {
    const partes = String(valor || '').slice(0, 10).split('-');
    return partes.length === 3 && partes[0].length === 4 ? `${partes[2]}/${partes[1]}/${partes[0]}` : '-';
}

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caractere => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[caractere]);
}

campoPesquisa.addEventListener('input', renderizarProdutos);
formPesquisa.addEventListener('submit', evento => {
    evento.preventDefault();
    renderizarProdutos();
});


// Carrossel automático da página inicial.
(function iniciarCarrossel() {
    const carrossel = document.getElementById('carrosselDestaque');
    if (!carrossel) return;
    const slides = [...carrossel.querySelectorAll('.slide-carrossel')];
    const indicadores = [...carrossel.querySelectorAll('.indicador')];
    const anterior = carrossel.querySelector('.seta-carrossel.anterior');
    const proximo = carrossel.querySelector('.seta-carrossel.proximo');
    if (!slides.length) return;
    let atual = 0;
    let intervalo;

    function mostrarSlide(indice) {
        atual = (indice + slides.length) % slides.length;
        slides.forEach((slide, i) => slide.classList.toggle('ativo', i === atual));
        indicadores.forEach((indicador, i) => {
            indicador.classList.toggle('ativo', i === atual);
            indicador.setAttribute('aria-current', i === atual ? 'true' : 'false');
        });
    }
    function reiniciar() {
        clearInterval(intervalo);
        intervalo = setInterval(() => mostrarSlide(atual + 1), 5000);
    }
    anterior?.addEventListener('click', () => { mostrarSlide(atual - 1); reiniciar(); });
    proximo?.addEventListener('click', () => { mostrarSlide(atual + 1); reiniciar(); });
    indicadores.forEach((indicador, i) => indicador.addEventListener('click', () => { mostrarSlide(i); reiniciar(); }));
    mostrarSlide(0);
    reiniciar();
})();

carregarCategorias();
carregarPromocoes();
carregarProdutos();


const botaoPedidos = document.getElementById('botaoPedidos');
const botaoDevolucoes = document.getElementById('botaoDevolucoes');

const secaoProdutos = document.querySelector('.secao-produtos');
const secaoHistorico = document.getElementById('secaoHistorico');
const tituloHistorico = document.getElementById('tituloHistorico');
const listaHistorico = document.getElementById('listaHistorico');
const botaoVoltarProdutos = document.getElementById('botaoVoltarProdutos');

function verificarLogin() {
    const tokenAtual = sessionStorage.getItem('token');
    const perfilAtual = sessionStorage.getItem('perfil');

    if (!tokenAtual || perfilAtual !== 'cliente') {
        alert('Faça o login primeiro!');
        return false;
    }

    return true;
}

function etiquetaStatusPedido(status) {
    const texto = String(status || 'Não informado').trim().replace(/^entregando$/i, 'Pedido pronto');
    const chave = texto.toLowerCase();
    const classe = chave === 'entregue' || chave === 'concluído' || chave === 'concluido' ? 'status-entregue'
        : chave === 'pedido pronto' ? 'status-pronto'
        : chave === 'em andamento' ? 'status-andamento'
        : chave === 'não confirmado' || chave === 'nao confirmado' ? 'status-pendente'
        : chave === 'cancelado' ? 'status-cancelado'
        : 'status-outro';
    return `<span class="status-pedido ${classe}">${escaparHTML(texto)}</span>`;
}

function pagamentoJaConfirmado(registro) {
    return ['confirmado', 'pago'].includes(String(registro.status_pagamento || '').trim().toLowerCase());
}

function dataHoraBR(valor) {
    return valor ? new Date(valor).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
}

// Avisos e botão de cancelar que aparecem no cartão de cada pedido.
function situacaoExtraPedido(registro) {
    const linhas = [];
    const status = String(registro.status_pedido || '').trim().toLowerCase();
    const cancelado = status === 'cancelado';
    const link = '<a href="../notificacoes/notificacoes.html">Ver em Notificações</a>';

    if (registro.cancelamento_status === 'aguardando_cliente') {
        linhas.push(`<p class="aviso-pedido aviso-acao">⚠️ A loja pediu o cancelamento deste pedido (motivo: ${escaparHTML(registro.cancelamento_motivo || 'não informado')}). Responda: ${link}</p>`);
    }
    if (registro.estorno_status === 'pendente') {
        linhas.push(`<p class="aviso-pedido">💸 Estorno em andamento. A loja tem até ${escaparHTML(dataHoraBR(registro.estorno_prazo))} para fazer o estorno.</p>`);
    } else if (registro.estorno_status === 'aguardando_cliente') {
        linhas.push(`<p class="aviso-pedido aviso-acao">💸 A loja informou que fez o estorno. Confirme se recebeu: ${link}</p>`);
    } else if (registro.estorno_status === 'nao_recebido') {
        linhas.push('<p class="aviso-pedido">Você informou que não recebeu o estorno. A loja foi avisada.</p>');
    } else if (registro.estorno_status === 'confirmado') {
        linhas.push('<p class="aviso-pedido aviso-ok">✔ Estorno confirmado por você.</p>');
    }
    if (!cancelado && status === 'entregue' && registro.entrega_ou_retirada === 'entrega' && registro.entregue_em) {
        if (!registro.confirmacao_entrega && registro.dentro_prazo_entrega) {
            linhas.push(`<p class="aviso-pedido aviso-acao">📦 Confirme se recebeu este pedido até ${escaparHTML(dataHoraBR(registro.prazo_entrega))}: ${link}</p>`);
        } else if (registro.confirmacao_entrega === 'recebido') {
            linhas.push('<p class="aviso-pedido aviso-ok">✔ Entrega confirmada por você.</p>');
        } else if (registro.confirmacao_entrega === 'nao_recebido') {
            linhas.push('<p class="aviso-pedido">Você informou que não recebeu. A loja foi avisada.</p>');
        }
    }
    // Enquanto a loja não confirma o pagamento, o cliente pode cancelar.
    if (!cancelado && !pagamentoJaConfirmado(registro)) {
        linhas.push(`<p class="aviso-pedido">A loja ainda não confirmou o seu pagamento.</p>
            <button type="button" class="botao-cancelar-pedido" data-cancelar-pedido="${Number(registro.id_pedido)}">Cancelar pedido</button>`);
    }
    return linhas.join('');
}

async function carregarHistorico(tipo) {
    if (!verificarLogin()) return;

    secaoProdutos.hidden = true;
    secaoHistorico.hidden = false;

    tituloHistorico.textContent =
        tipo === 'pedidos' ? 'Pedidos realizados' : 'Devoluções';
    document.getElementById('avisoDevolucoes').hidden = tipo !== 'devolucoes';

    listaHistorico.innerHTML = '<p>Carregando...</p>';

    try {
        const tokenAtual = sessionStorage.getItem('token');

        const rota = tipo === 'pedidos'
            ? '/pedido/meus-pedidos'
            : '/devolucao/minhas-devolucoes';

        const resposta = await fetch(`${API}${rota}`, {
            headers: {
                Authorization: `Bearer ${tokenAtual}`
            }
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.mensagem || 'Não foi possível carregar os dados.');
        }

        const registros = tipo === 'pedidos'
            ? dados.pedidos
            : dados.devolucoes;

        if (!registros || registros.length === 0) {
            listaHistorico.innerHTML = '<p>Nenhum registro encontrado.</p>';
            return;
        }

        listaHistorico.innerHTML = registros.map(registro => `
            <article class="item-historico">
                <h3>
                    ${tipo === 'pedidos' ? 'Pedido' : 'Devolução'}
                    #${registro.id_pedido || registro.id_devolucao}
                </h3>

                <p><strong>Data:</strong> ${formatarDataBR(registro.data_pedido || registro.data_devolucao)}</p>

                ${tipo === 'pedidos' ? `<p><strong>Status:</strong> ${etiquetaStatusPedido(registro.status_pedido)}</p>` : ''}

                ${tipo === 'pedidos' && registro.codigo_verificacao ? `
                    <p style="background:#f9f7fd;border:1px dashed #6f58a8;padding:8px 12px;border-radius:8px;margin:8px 0;">
                        <strong>Código de verificação (${registro.entrega_ou_retirada === 'entrega' ? 'para entrega' : 'para retirada'}):</strong>
                        <span style="font-size:1.15em;font-weight:700;letter-spacing:2px;color:#6f58a8;margin-left:6px;">${escaparHTML(registro.codigo_verificacao)}</span>
                    </p>
                ` : ''}

                ${tipo === 'devolucoes' ? `
                    <p><strong>Pedido relacionado:</strong> #${registro.pedido_id_pedido}</p>
                    <p><strong>Motivo:</strong> ${escaparHTML(registro.motivo_devolucao)}</p>
                ` : ''}

                <p><strong>Valor:</strong> ${formatarPreco(registro.valor_total)}</p>
                ${tipo === 'pedidos' ? situacaoExtraPedido(registro) : ''}

                <h4>Produtos:</h4>

                <ul>
                    ${(registro.produtos || []).map(produto => `
                        <li>
                            ${escaparHTML(produto.nome_produto)}
                            — Quantidade: ${produto.quantidade}
                            ${produto.embrulhar === 'sim' ? ' 🎁 (Embrulhado)' : ''}
                        </li>
                    `).join('')}
                </ul>
            </article>
        `).join('');

    } catch (erro) {
        console.error(erro);
        listaHistorico.innerHTML = `<p>${escaparHTML(erro.message)}</p>`;
    }
}

botaoPedidos.addEventListener('click', () => {
    carregarHistorico('pedidos');
    if (!secaoHistorico.hidden) secaoHistorico.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

listaHistorico.addEventListener('click', async evento => {
    const botao = evento.target.closest('[data-cancelar-pedido]');
    if (!botao) return;
    const id = botao.dataset.cancelarPedido;
    if (!confirm(`Cancelar o pedido #${id}? Essa ação não pode ser desfeita.`)) return;
    botao.disabled = true;
    try {
        const resposta = await fetch(`${API}/pedido/${id}/cancelar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('token')}` },
            body: '{}'
        });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível cancelar o pedido.');
        alert(dados.mensagem);
        atualizarContadorNotificacoes();
        carregarHistorico('pedidos');
    } catch (erro) {
        alert(erro.message === 'Failed to fetch' ? 'Não foi possível conectar ao servidor.' : erro.message);
        botao.disabled = false;
    }
});

botaoDevolucoes.addEventListener('click', () => {
    carregarHistorico('devolucoes');
    if (!secaoHistorico.hidden) secaoHistorico.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function mostrarProdutos() {
    secaoHistorico.hidden = true;
    secaoProdutos.hidden = false;
    categoriaSelecionada = 'todas';
    definirModoPromocoes(false);
    campoPesquisa.value = '';
    renderizarCategorias();
    renderizarProdutos();
    secaoProdutos.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

botaoVoltarProdutos.addEventListener('click', mostrarProdutos);
document.getElementById('botaoProdutos').addEventListener('click', mostrarProdutos);
