/*
 * Aviso de cookies (LGPD) das telas do cliente.
 *
 * Cookies usados pelo site:
 *   sessao                  essencial    mantém o login (httpOnly, definido pelo servidor, 2 horas)
 *   cookies_consentimento   essencial    guarda a escolha feita neste aviso (180 dias)
 *   email_lembrado          preferência  lembra o e-mail na tela de login, se a pessoa pedir (30 dias)
 *
 * API usada pelas telas:
 *   CookiesAviso.permitido('preferencias')  → true/false
 *   CookiesAviso.permitir('preferencias')   → registra o consentimento (ex.: ao marcar "Lembrar meu e-mail")
 *   CookiesAviso.abrir()                    → reabre o painel de escolhas
 *   CookiesAviso.ler(nome) / gravar(nome, valor, dias) / apagar(nome)
 */
(function () {
    'use strict';

    const NOME = 'cookies_consentimento';
    const VERSAO = 'v1';
    const DURACAO_DIAS = 180;
    const COOKIES_DE_PREFERENCIA = ['email_lembrado'];
    // Endereço deste script (só dá para ler durante o carregamento); o CSS fica no mesmo lugar.
    const ENDERECO_DO_SCRIPT = (document.currentScript && document.currentScript.src) || '';

    // ---------- cookies simples ----------
    function ler(nome) {
        const par = document.cookie.split('; ').find(item => item.startsWith(nome + '='));
        if (!par) return null;
        try { return decodeURIComponent(par.slice(nome.length + 1)); } catch (erro) { return null; }
    }

    function gravar(nome, valor, dias) {
        const seguro = window.location.protocol === 'https:' ? '; Secure' : '';
        // Deixa ":" e "@" legíveis no DevTools (são caracteres válidos em cookie).
        const codificado = encodeURIComponent(valor).replace(/%3A/gi, ':').replace(/%40/g, '@').replace(/%2B/gi, '+');
        document.cookie = `${nome}=${codificado}; Max-Age=${Math.round(dias * 86400)}; Path=/; SameSite=Lax${seguro}`;
    }

    function apagar(nome) {
        document.cookie = `${nome}=; Max-Age=0; Path=/; SameSite=Lax`;
    }

    // ---------- consentimento ----------
    // Valor do cookie: "v1:essenciais" ou "v1:essenciais+preferencias".
    function categoriasAceitas() {
        const valor = ler(NOME);
        if (!valor || !valor.startsWith(VERSAO + ':')) return null; // ainda não escolheu
        return valor.slice(VERSAO.length + 1).split('+').filter(Boolean);
    }

    function salvarEscolha(preferencias) {
        gravar(NOME, `${VERSAO}:essenciais${preferencias ? '+preferencias' : ''}`, DURACAO_DIAS);
        if (!preferencias) COOKIES_DE_PREFERENCIA.forEach(apagar);
    }

    function permitido(categoria) {
        if (categoria === 'essenciais') return true;
        const aceitas = categoriasAceitas();
        return Boolean(aceitas && aceitas.includes(categoria));
    }

    function permitir(categoria) {
        if (categoria !== 'preferencias') return;
        salvarEscolha(true);
        atualizarBotaoFlutuante();
    }

    // ---------- interface ----------
    let painel = null;
    let botaoFlutuante = null;

    function criar(tag, atributos, filhos) {
        const el = document.createElement(tag);
        Object.entries(atributos || {}).forEach(([k, v]) => {
            if (k === 'texto') el.textContent = v;
            else el.setAttribute(k, v);
        });
        (filhos || []).forEach(f => el.appendChild(f));
        return el;
    }

    function linhaTabela(nome, finalidade, duracao) {
        return criar('tr', {}, [
            criar('td', { texto: nome }),
            criar('td', { texto: finalidade }),
            criar('td', { texto: duracao })
        ]);
    }

    function montarPainel() {
        const aceitas = categoriasAceitas() || [];

        const caixaPreferencias = criar('input', { type: 'checkbox', id: 'cookiesPreferencias' });
        caixaPreferencias.checked = aceitas.includes('preferencias');

        const caixaEssenciais = criar('input', { type: 'checkbox', checked: '', disabled: '' });
        caixaEssenciais.checked = true;

        const detalhes = criar('div', { class: 'cookies-detalhes', hidden: '' }, [
            criar('label', { class: 'cookies-opcao' }, [
                caixaEssenciais,
                criar('span', {}, [
                    criar('strong', { texto: 'Essenciais (sempre ativos)' }),
                    criar('small', { texto: 'Mantêm você conectado e guardam esta escolha. O carrinho fica salvo no armazenamento do navegador.' })
                ])
            ]),
            criar('label', { class: 'cookies-opcao' }, [
                caixaPreferencias,
                criar('span', {}, [
                    criar('strong', { texto: 'Preferências' }),
                    criar('small', { texto: 'Lembram o seu e-mail na tela de login para você não digitar de novo.' })
                ])
            ]),
            criar('div', { class: 'cookies-tabela-rolagem' }, [
                criar('table', {}, [
                    criar('thead', {}, [criar('tr', {}, [
                        criar('th', { texto: 'Cookie' }), criar('th', { texto: 'Para que serve' }), criar('th', { texto: 'Dura' })
                    ])]),
                    criar('tbody', {}, [
                        linhaTabela('sessao', 'Login (definido pelo servidor, o site não consegue ler)', '2 horas'),
                        linhaTabela('cookies_consentimento', 'Guarda a sua escolha neste aviso', '180 dias'),
                        linhaTabela('email_lembrado', 'Lembra o e-mail no login (opcional)', '30 dias')
                    ])
                ])
            ]),
            criar('div', { class: 'cookies-acoes' }, [
                criar('button', { type: 'button', class: 'cookies-botao cookies-botao-principal', 'data-acao': 'salvar', texto: 'Salvar escolhas' })
            ])
        ]);

        const acoesRapidas = criar('div', { class: 'cookies-acoes' }, [
            criar('button', { type: 'button', class: 'cookies-botao', 'data-acao': 'essenciais', texto: 'Somente essenciais' }),
            criar('button', { type: 'button', class: 'cookies-botao', 'data-acao': 'personalizar', 'aria-expanded': 'false', texto: 'Personalizar' }),
            criar('button', { type: 'button', class: 'cookies-botao cookies-botao-principal', 'data-acao': 'aceitar', texto: 'Aceitar todos' })
        ]);

        const el = criar('section', { class: 'cookies-aviso', role: 'dialog', 'aria-labelledby': 'cookiesTitulo', 'aria-describedby': 'cookiesTexto' }, [
            criar('h2', { id: 'cookiesTitulo', texto: 'Cookies na Parigot Presentes' }),
            criar('p', { id: 'cookiesTexto', texto: 'Usamos cookies essenciais para manter você conectado e fazer o site funcionar. Os cookies de preferências são opcionais e só lembram o seu e-mail no login. Você pode mudar sua escolha quando quiser.' }),
            detalhes,
            acoesRapidas
        ]);

        el.addEventListener('click', evento => {
            const botao = evento.target.closest('[data-acao]');
            if (!botao) return;
            const acao = botao.dataset.acao;

            if (acao === 'personalizar') {
                const abrindo = detalhes.hidden;
                detalhes.hidden = !abrindo;
                botao.setAttribute('aria-expanded', String(abrindo));
                acoesRapidas.hidden = abrindo;
                return;
            }

            if (acao === 'aceitar') salvarEscolha(true);
            else if (acao === 'essenciais') salvarEscolha(false);
            else if (acao === 'salvar') salvarEscolha(caixaPreferencias.checked);

            fechar();
        });

        el.addEventListener('keydown', evento => {
            if (evento.key === 'Escape' && categoriasAceitas()) fechar();
        });

        return el;
    }

    function abrir() {
        if (painel) painel.remove();
        painel = montarPainel();
        document.body.appendChild(painel);
        if (botaoFlutuante) botaoFlutuante.hidden = true;
        const primeiro = painel.querySelector('button');
        if (primeiro) primeiro.focus({ preventScroll: true });
    }

    function fechar() {
        if (painel) { painel.remove(); painel = null; }
        atualizarBotaoFlutuante();
        if (botaoFlutuante) botaoFlutuante.focus({ preventScroll: true });
    }

    function atualizarBotaoFlutuante() {
        if (!botaoFlutuante) {
            botaoFlutuante = criar('button', { type: 'button', class: 'cookies-flutuante', 'aria-label': 'Abrir preferências de cookies', title: 'Preferências de cookies' }, [
                criar('span', { 'aria-hidden': 'true', texto: '🍪' }),
                criar('span', { texto: 'Cookies' })
            ]);
            botaoFlutuante.addEventListener('click', abrir);
            document.body.appendChild(botaoFlutuante);
        }
        botaoFlutuante.hidden = Boolean(painel) || !categoriasAceitas();
    }

    function iniciar() {
        // Carrega o CSS que fica ao lado deste script (cookies-aviso.css).
        if (ENDERECO_DO_SCRIPT) {
            document.head.appendChild(criar('link', { rel: 'stylesheet', href: ENDERECO_DO_SCRIPT.replace(/\.js(\?.*)?$/, '.css') }));
        }

        if (categoriasAceitas()) atualizarBotaoFlutuante();
        else abrir();
    }

    window.CookiesAviso = { ler, gravar, apagar, permitido, permitir, abrir };

    // Garante que o <body> exista antes de desenhar o aviso.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
