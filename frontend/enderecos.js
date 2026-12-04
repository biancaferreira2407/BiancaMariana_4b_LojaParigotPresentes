/*
 * Formulário de endereço reutilizável (cliente e admin).
 *
 * O usuário digita o CEP; ao completar os 8 números o servidor consulta o CEP
 * (GET /endereco/cep/:cep) e preenche rua, bairro, cidade e estado. Falta informar só o número
 * (e o complemento, opcional). Se o CEP não trouxer rua/bairro (cidades pequenas com CEP único),
 * esses dois campos ficam liberados para digitação.
 *
 * Uso:
 *   const form = EnderecoForm.criar(document.getElementById('local'), { api: 'http://localhost:3001' });
 *   const dados = form.obterDados();   // { cep, rua, numero, complemento, bairro, cidade, estado } ou null (mostra o erro na tela)
 *   form.preencher(endereco);          // edição de um endereço já salvo
 *   form.limpar();
 */
(function () {
    'use strict';

    let contador = 0;

    function injetarEstilo() {
        if (document.getElementById('estilo-endereco-form')) return;
        const estilo = document.createElement('style');
        estilo.id = 'estilo-endereco-form';
        estilo.textContent = `
            .end-form{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;width:100%;text-align:left}
            .end-form .end-campo{display:grid;gap:5px;min-width:0}
            .end-form .end-cep{grid-column:span 2}.end-form .end-numero{grid-column:span 2}.end-form .end-complemento{grid-column:span 2}
            .end-form .end-rua{grid-column:span 4}.end-form .end-bairro{grid-column:span 2}
            .end-form .end-cidade{grid-column:span 4}.end-form .end-estado{grid-column:span 2}
            .end-form label{font-size:.82rem;font-weight:600}
            .end-form input{width:100%;box-sizing:border-box;padding:10px 11px;border:1px solid #d2c9e2;border-radius:8px;font:inherit;font-size:.92rem;background:#fff;color:inherit}
            .end-form input:focus{outline:none;border-color:var(--rosa,#6f58a8);box-shadow:0 0 0 3px rgba(111, 88, 168, .13)}
            .end-form input[readonly]{background:#efebf5;color:#59516a;cursor:default}
            .end-form .end-msg{grid-column:1/-1;min-height:1.1em;margin:0;font-size:.78rem;color:#736a89}
            .end-form .end-msg.end-erro{color:#b0443c}.end-form .end-msg.end-ok{color:#4f7a4f}
            @media(max-width:560px){.end-form{grid-template-columns:repeat(2,minmax(0,1fr))}
                .end-form .end-campo{grid-column:span 2!important}.end-form .end-cep,.end-form .end-numero,.end-form .end-estado{grid-column:span 1!important}}
        `;
        document.head.appendChild(estilo);
    }

    function mascararCep(valor) {
        const d = String(valor || '').replace(/\D/g, '').slice(0, 8);
        return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
    }

    function criar(container, opcoes = {}) {
        injetarEstilo();
        const api = opcoes.api || 'http://localhost:3001';
        const id = `end${++contador}`;

        container.innerHTML = `
            <div class="end-form">
                <div class="end-campo end-cep"><label for="${id}Cep">CEP *</label>
                    <input id="${id}Cep" type="text" inputmode="numeric" maxlength="9" placeholder="00000-000" autocomplete="postal-code"></div>
                <div class="end-campo end-numero"><label for="${id}Numero">Número *</label>
                    <input id="${id}Numero" type="text" maxlength="10" placeholder="Ex.: 123" autocomplete="off"></div>
                <div class="end-campo end-complemento"><label for="${id}Compl">Complemento</label>
                    <input id="${id}Compl" type="text" maxlength="60" placeholder="Apto, bloco... (opcional)" autocomplete="off"></div>
                <div class="end-campo end-rua"><label for="${id}Rua">Rua *</label>
                    <input id="${id}Rua" type="text" maxlength="120" readonly placeholder="Preenchida pelo CEP"></div>
                <div class="end-campo end-bairro"><label for="${id}Bairro">Bairro *</label>
                    <input id="${id}Bairro" type="text" maxlength="80" readonly placeholder="Preenchido pelo CEP"></div>
                <div class="end-campo end-cidade"><label for="${id}Cidade">Cidade *</label>
                    <input id="${id}Cidade" type="text" readonly placeholder="Preenchida pelo CEP"></div>
                <div class="end-campo end-estado"><label for="${id}Estado">Estado *</label>
                    <input id="${id}Estado" type="text" readonly placeholder="UF"></div>
                <p class="end-msg" id="${id}Msg" aria-live="polite"></p>
            </div>`;

        const el = n => container.querySelector(`#${id}${n}`);
        const campos = { cep: el('Cep'), numero: el('Numero'), complemento: el('Compl'), rua: el('Rua'), bairro: el('Bairro'), cidade: el('Cidade'), estado: el('Estado') };
        const msg = el('Msg');
        let consulta = 0;      // descarta respostas de consultas antigas
        let cepConsultado = null;

        function mensagem(texto, tipo = '') {
            msg.textContent = texto || '';
            msg.className = `end-msg ${tipo ? `end-${tipo}` : ''}`;
        }

        function limparAutomaticos() {
            ['rua', 'bairro', 'cidade', 'estado'].forEach(c => { campos[c].value = ''; });
            campos.rua.readOnly = true; campos.bairro.readOnly = true;
            cepConsultado = null;
        }

        async function consultar(cep) {
            const minha = ++consulta;
            mensagem('Consultando CEP...');
            try {
                const resposta = await fetch(`${api}/endereco/cep/${cep}`);
                const dados = await resposta.json();
                if (minha !== consulta) return;
                if (!resposta.ok || !dados.sucesso) throw new Error(dados.mensagem || 'CEP não encontrado.');
                const e = dados.endereco;
                campos.rua.value = e.rua; campos.bairro.value = e.bairro;
                campos.cidade.value = e.cidade; campos.estado.value = e.estado;
                // Rua/bairro que o CEP não trouxe ficam liberados para o usuário digitar.
                campos.rua.readOnly = Boolean(e.rua); campos.bairro.readOnly = Boolean(e.bairro);
                cepConsultado = e;
                mensagem(e.rua && e.bairro ? 'Endereço encontrado. Informe o número.' : 'CEP encontrado. Complete a rua e o bairro e informe o número.', 'ok');
                (e.rua ? campos.numero : campos.rua).focus();
            } catch (erro) {
                if (minha !== consulta) return;
                limparAutomaticos();
                mensagem(erro.message || 'Não foi possível consultar o CEP.', 'erro');
            }
        }

        campos.cep.addEventListener('input', () => {
            campos.cep.value = mascararCep(campos.cep.value);
            consulta++;
            limparAutomaticos();
            const digitos = campos.cep.value.replace(/\D/g, '');
            if (digitos.length === 8) consultar(digitos); else mensagem('');
        });

        function obterDados() {
            const cep = campos.cep.value.replace(/\D/g, '');
            const dados = {
                cep, rua: campos.rua.value.trim(), numero: campos.numero.value.trim(),
                complemento: campos.complemento.value.trim(), bairro: campos.bairro.value.trim(),
                cidade: campos.cidade.value.trim(), estado: campos.estado.value.trim()
            };
            const erro = !/^\d{8}$/.test(cep) ? ['cep', 'Informe um CEP válido com 8 números.']
                : !cepConsultado ? ['cep', 'Aguarde a consulta do CEP ou informe um CEP existente.']
                : !dados.rua ? ['rua', 'Informe a rua.']
                : !dados.numero ? ['numero', 'Informe o número.']
                : !dados.bairro ? ['bairro', 'Informe o bairro.']
                : !dados.cidade || !dados.estado ? ['cep', 'Cidade e estado não identificados. Confira o CEP.']
                : null;
            if (erro) { mensagem(erro[1], 'erro'); campos[erro[0]].focus(); return null; }
            return dados;
        }

        function limpar() {
            consulta++;
            Object.values(campos).forEach(c => { c.value = ''; });
            campos.rua.readOnly = true; campos.bairro.readOnly = true;
            cepConsultado = null; mensagem('');
        }

        function preencher(e) {
            limpar();
            campos.cep.value = mascararCep(e.cep);
            campos.numero.value = e.numero || ''; campos.complemento.value = e.complemento || '';
            campos.rua.value = e.rua || ''; campos.bairro.value = e.bairro || '';
            campos.cidade.value = e.cidade || ''; campos.estado.value = e.estado || '';
            // Reconsulta para validar o CEP de novo e liberar rua/bairro se o CEP não os fornece.
            cepConsultado = { rua: e.rua, bairro: e.bairro, cidade: e.cidade, estado: e.estado };
            const digitos = String(e.cep || '').replace(/\D/g, '');
            if (digitos.length === 8) {
                fetch(`${api}/endereco/cep/${digitos}`).then(r => r.json()).then(d => {
                    if (d.sucesso) { campos.rua.readOnly = Boolean(d.endereco.rua); campos.bairro.readOnly = Boolean(d.endereco.bairro); }
                }).catch(() => {});
            }
        }

        function desabilitar(sim) { Object.values(campos).forEach(c => { c.disabled = sim; }); }

        return { obterDados, limpar, preencher, desabilitar, focar: () => campos.cep.focus() };
    }

    window.EnderecoForm = { criar };
})();
