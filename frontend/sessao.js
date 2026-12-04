/*
 * Cookie de sessão no navegador.
 *
 * O servidor grava o cookie "sessao" (httpOnly) no login. Para o navegador enviá-lo de volta
 * nas chamadas à API (que fica em outra porta), o fetch precisa de credentials: 'include'.
 * Este script faz isso automaticamente para toda chamada feita à API — as telas continuam
 * usando fetch normalmente.
 *
 * Também oferece Sessao.encerrar(), que pede ao servidor para apagar o cookie (usado no "Sair").
 *
 * Deve ser incluído no <head>, ANTES dos demais scripts.
 */
(function () {
    'use strict';

    const API = 'http://localhost:3001';
    const fetchOriginal = window.fetch.bind(window);

    window.fetch = function (entrada, opcoes) {
        const url = typeof entrada === 'string' ? entrada : (entrada && entrada.url) || String(entrada || '');

        if (url.startsWith(API) && !(opcoes && opcoes.credentials)) {
            opcoes = Object.assign({}, opcoes, { credentials: 'include' });
        }

        return fetchOriginal(entrada, opcoes);
    };

    window.Sessao = {
        // Apaga o cookie de sessão no servidor. Não bloqueia a tela: se falhar, o cookie vence sozinho em 2h.
        encerrar() {
            return fetchOriginal(`${API}/login/sair`, { method: 'POST', credentials: 'include', keepalive: true })
                .catch(() => { /* servidor desligado: nada a fazer */ });
        }
    };
})();
