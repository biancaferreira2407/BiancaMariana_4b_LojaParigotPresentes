const API = 'http://localhost:3001';
const token = sessionStorage.getItem('token');

if (!token || sessionStorage.getItem('perfil') !== 'cliente') {
    alert('Faça o login primeiro!');
    window.location.href = '../login/login.html';
}

const lista = document.getElementById('lista');
const mensagem = document.getElementById('mensagem');

const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dataHora = valor => valor ? new Date(valor).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';

function mostrarMensagem(texto, tipo) {
    mensagem.textContent = texto || '';
    mensagem.className = 'mensagem' + (tipo ? ' ' + tipo : '');
}

// Cada botão chama uma rota do backend.
const ACOES = {
    entrega_recebida:        { rotulo: 'Recebi o pedido', principal: true, rota: id => `/pedido/${id}/confirmar-entrega`, corpo: { recebido: true } },
    entrega_nao_recebida:    { rotulo: 'Não recebi', rota: id => `/pedido/${id}/confirmar-entrega`, corpo: { recebido: false }, confirmar: 'Confirmar que você NÃO recebeu este pedido? A loja será avisada.' },
    cancelamento_aceitar:    { rotulo: 'Aceitar o cancelamento', principal: true, rota: id => `/pedido/${id}/responder-cancelamento`, corpo: { aceitar: true }, confirmar: 'Aceitar o cancelamento deste pedido?' },
    cancelamento_recusar:    { rotulo: 'Recusar', rota: id => `/pedido/${id}/responder-cancelamento`, corpo: { aceitar: false }, confirmar: 'Recusar o cancelamento? O pedido continuará normalmente.' },
    estorno_recebido:        { rotulo: 'Recebi o estorno', principal: true, rota: id => `/pedido/${id}/confirmar-estorno`, corpo: { recebido: true } },
    estorno_nao_recebido:    { rotulo: 'Não recebi o estorno', rota: id => `/pedido/${id}/confirmar-estorno`, corpo: { recebido: false } },
    pedido_cancelar:         { rotulo: 'Cancelar pedido', rota: id => `/pedido/${id}/cancelar`, corpo: {}, confirmar: 'Cancelar este pedido? Essa ação não pode ser desfeita.' }
};

function html(n) {
    const botoes = (n.acoes || []).map(chave => {
        const a = ACOES[chave];
        return a ? `<button type="button" class="botao ${a.principal ? 'principal' : ''}" data-acao="${chave}" data-pedido="${Number(n.id_pedido)}">${escapar(a.rotulo)}</button>` : '';
    }).join('');
    return `
        <article class="notificacao ${n.requer_acao ? 'requer-acao' : ''}">
            ${n.requer_acao ? '<span class="selo-acao">Precisa da sua resposta</span>' : ''}
            <h2>${escapar(n.titulo)}</h2>
            <p>${escapar(n.texto)}</p>
            ${botoes ? `<div class="acoes">${botoes}</div>` : ''}
            ${n.quando ? `<div class="rodape-notificacao"><span class="quando">${escapar(dataHora(n.quando))}</span></div>` : ''}
        </article>`;
}

async function carregar() {
    try {
        const resposta = await fetch(`${API}/pedido/minhas-notificacoes`, { headers: { Authorization: `Bearer ${token}` } });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível carregar as notificações.');
        lista.innerHTML = dados.notificacoes.length
            ? dados.notificacoes.map(html).join('')
            : '<p class="vazio">Você não tem notificações no momento.</p>';
    } catch (erro) {
        lista.innerHTML = `<p class="vazio">${escapar(erro.message === 'Failed to fetch' ? 'Não foi possível conectar ao servidor.' : erro.message)}</p>`;
    }
}

lista.addEventListener('click', async evento => {
    const botao = evento.target.closest('button[data-acao]');
    if (!botao) return;
    const acao = ACOES[botao.dataset.acao];
    if (!acao || (acao.confirmar && !confirm(acao.confirmar))) return;

    botao.disabled = true;
    mostrarMensagem('');
    try {
        const resposta = await fetch(`${API}${acao.rota(botao.dataset.pedido)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(acao.corpo)
        });
        const dados = await resposta.json();
        if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'Não foi possível concluir a ação.');
        mostrarMensagem(dados.mensagem, 'ok');
        await carregar();
    } catch (erro) {
        mostrarMensagem(erro.message === 'Failed to fetch' ? 'Não foi possível conectar ao servidor.' : erro.message, 'erro');
        botao.disabled = false;
    }
});

carregar();
