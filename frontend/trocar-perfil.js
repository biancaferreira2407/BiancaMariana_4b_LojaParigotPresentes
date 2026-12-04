/*
 * Troca de perfil (cliente <-> admin) para quem tem os dois cadastros.
 *
 * TrocarPerfil.iniciar({ botao, perfilAtual, destino, textoParaAdmin, textoParaCliente })
 *   - "botao" começa escondido (hidden); só aparece se o servidor confirmar que a pessoa tem o outro perfil.
 *   - ao clicar, pede um novo token ao servidor (sem senha) e vai para "destino".
 */
(function () {
    'use strict';
    const API = 'http://localhost:3001';
    const cabecalho = () => ({ 'Authorization': `Bearer ${sessionStorage.getItem('token')}`, 'Content-Type': 'application/json' });

    async function iniciar({ botao, perfilAtual, destino }) {
        if (!botao || !sessionStorage.getItem('token') || sessionStorage.getItem('perfil') !== perfilAtual) return;
        const outro = perfilAtual === 'admin' ? 'cliente' : 'admin';

        try {
            const r = await fetch(`${API}/login/perfis`, { headers: cabecalho() });
            const d = await r.json();
            if (!r.ok || !d.sucesso || !d.perfis.includes(outro)) return;
        } catch (erro) { return; }

        botao.hidden = false;
        botao.addEventListener('click', async () => {
            botao.disabled = true;
            try {
                const r = await fetch(`${API}/login/trocar-perfil`, { method: 'POST', headers: cabecalho(), body: JSON.stringify({ perfil: outro }) });
                const d = await r.json();
                if (!r.ok || !d.sucesso) throw new Error(d.mensagem || 'Não foi possível trocar de conta.');
                sessionStorage.setItem('token', d.token);
                sessionStorage.setItem('perfil', d.perfil);
                sessionStorage.setItem('cliente', JSON.stringify(d.cliente));
                if (d.perfil === 'admin') sessionStorage.setItem('permissoes', JSON.stringify(d.permissoes || []));
                else sessionStorage.removeItem('permissoes');
                window.location.href = destino;
            } catch (erro) {
                alert(erro.message);
                botao.disabled = false;
            }
        });
    }

    window.TrocarPerfil = { iniciar };
})();
