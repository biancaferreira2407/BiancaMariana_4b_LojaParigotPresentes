/*
 * Select pesquisável (comportamento de "datalist").
 *
 * Basta incluir este arquivo na página: todo <select> vira um campo onde se pode
 * digitar para filtrar as opções (sem diferenciar maiúsculas/acentos). O <select> original
 * continua na página (escondido) e é ele quem guarda o valor, então o restante do código
 * (select.value, eventos "change", select.disabled, recriar opções, form.reset...) segue igual.
 * Para um select específico ficar como estava, use o atributo data-sem-busca.
 */
(function () {
    'use strict';

    const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const descValue = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    const descIndex = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
    let contador = 0;

    function injetarEstilo() {
        if (document.getElementById('cbx-estilo')) return;
        const estilo = document.createElement('style');
        estilo.id = 'cbx-estilo';
        estilo.textContent = `
            .cbx-oculto { display: none !important; }
            .cbx-wrap { position: relative; display: inline-block; vertical-align: middle; max-width: 100%; }
            .cbx-wrap > .cbx-input { width: 100%; min-width: 0; box-sizing: border-box; padding-right: 26px; text-overflow: ellipsis; cursor: text;
                background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path d='M1 1l5 5 5-5' fill='none' stroke='%23777' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>");
                background-repeat: no-repeat; background-position: right 9px center; }
            .cbx-wrap > .cbx-input:disabled { cursor: not-allowed; }
            .cbx-lista { position: fixed; width: max-content; max-width: min(420px, 92vw); max-height: 260px; overflow-y: auto;
                margin: 0; padding: 4px; list-style: none; background: #fff; color: #2d2a35; border: 1px solid #cfc9d9; border-radius: 10px;
                box-shadow: 0 10px 28px rgba(26, 21, 39, .18); z-index: 10000; font-size: .92rem; text-align: left; }
            .cbx-lista[hidden] { display: none; }
            .cbx-item { padding: 8px 10px; border-radius: 7px; cursor: pointer; white-space: normal; }
            .cbx-item.ativo { background: var(--salmon, #e7e0f2); }
            .cbx-item.selecionado { font-weight: 700; }
            .cbx-item.desabilitado { opacity: .5; cursor: not-allowed; }
            .cbx-vazio { padding: 10px; opacity: .7; }
        `;
        document.head.appendChild(estilo);
    }

    function aprimorar(select) {
        if (select._cbx || select.multiple || select.hasAttribute('data-sem-busca') || (select.size && select.size > 1)) return;

        // Cópia (cloneNode) de um select já aprimorado: remove o widget clonado e refaz do zero.
        const pai = select.parentElement;
        if (pai && pai.classList.contains('cbx-wrap')) {
            pai.parentNode.insertBefore(select, pai);
            pai.remove();
            select.classList.remove('cbx-oculto');
        }

        injetarEstilo();
        const rect = select.getBoundingClientRect();
        const rectPai = select.parentElement ? select.parentElement.getBoundingClientRect() : null;
        const estilo = getComputedStyle(select);

        const wrap = document.createElement('span');
        wrap.className = 'cbx-wrap';
        if (estilo.display === 'block') wrap.style.display = 'block';
        if (rect.width > 0) {
            if (rectPai && rect.width >= rectPai.width - 6) wrap.style.width = '100%';
            else wrap.style.minWidth = Math.ceil(rect.width) + 'px';
        }

        const input = document.createElement('input');
        input.type = 'text';
        input.setAttribute('data-cbx-campo', '');
        input.className = 'cbx-input ' + select.className;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        const rotulo = select.getAttribute('aria-label') || (select.id && document.querySelector(`label[for="${select.id}"]`)?.textContent.trim());
        if (rotulo) input.setAttribute('aria-label', rotulo);
        if (select.style.cssText) input.style.cssText = select.style.cssText.replace(/display\s*:[^;]+;?/i, '');

        const lista = document.createElement('ul');
        lista.className = 'cbx-lista';
        lista.id = `cbx-lista-${++contador}`;
        lista.setAttribute('role', 'listbox');
        lista.hidden = true;
        input.setAttribute('aria-controls', lista.id);

        select.parentNode.insertBefore(wrap, select);
        // O <select> real vem ANTES do campo visível: o campo copia as classes do select (para o visual ficar igual),
        // então um querySelector('.classe-do-select') feito pela página precisa achar o select primeiro, não o campo.
        wrap.append(select, input, lista);
        select.classList.add('cbx-oculto');
        select.tabIndex = -1;

        const estado = { aberto: false, editando: false, ativo: -1, itens: [] };
        select._cbx = estado;

        const textoSelecionado = () => {
            const opcao = select.options[select.selectedIndex];
            return opcao ? opcao.textContent.trim() : '';
        };

        function sincronizar() {
            input.value = textoSelecionado();
            input.disabled = select.disabled;
            input.placeholder = select.options.length ? '' : '—';
            if (select.required) input.setCustomValidity(select.value === '' ? 'Selecione uma opção.' : '');
            else input.setCustomValidity('');
        }
        estado.sincronizar = sincronizar;

        function montarLista() {
            const termo = estado.editando ? semAcento(input.value) : '';
            estado.itens = [];
            lista.innerHTML = '';
            Array.from(select.options).forEach((opcao, indice) => {
                if (opcao.hidden) return;
                const texto = opcao.textContent.trim();
                if (termo && !semAcento(texto).includes(termo)) return;
                const li = document.createElement('li');
                li.className = 'cbx-item' + (opcao.selected ? ' selecionado' : '') + (opcao.disabled ? ' desabilitado' : '');
                li.setAttribute('role', 'option');
                li.textContent = texto || '\u00a0';
                li.dataset.indice = indice;
                lista.appendChild(li);
                estado.itens.push({ li, indice, desabilitado: opcao.disabled });
            });
            if (!estado.itens.length) {
                const vazio = document.createElement('li');
                vazio.className = 'cbx-vazio';
                vazio.textContent = 'Nenhuma opção encontrada';
                lista.appendChild(vazio);
            }
            const primeiro = estado.itens.findIndex(i => !i.desabilitado && (termo || select.options[i.indice].selected));
            definirAtivo(primeiro >= 0 ? primeiro : estado.itens.findIndex(i => !i.desabilitado), true);
        }

        function definirAtivo(posicao, rolar) {
            estado.ativo = posicao;
            estado.itens.forEach((item, i) => item.li.classList.toggle('ativo', i === posicao));
            if (rolar && posicao >= 0 && estado.itens[posicao]) estado.itens[posicao].li.scrollIntoView({ block: 'nearest' });
        }

        // A lista é "fixed" (não é cortada por tabelas/áreas com rolagem) e abre para cima se faltar espaço embaixo.
        function posicionar() {
            const r = input.getBoundingClientRect();
            const abaixo = window.innerHeight - r.bottom - 12;
            const acima = r.top - 12;
            const paraCima = abaixo < 160 && acima > abaixo;
            lista.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 24)) + 'px';
            lista.style.minWidth = r.width + 'px';
            lista.style.maxHeight = Math.max(100, Math.min(260, paraCima ? acima : abaixo)) + 'px';
            if (paraCima) { lista.style.top = 'auto'; lista.style.bottom = (window.innerHeight - r.top + 3) + 'px'; }
            else { lista.style.bottom = 'auto'; lista.style.top = (r.bottom + 3) + 'px'; }
        }
        estado.posicionar = posicionar;

        function abrir() {
            if (select.disabled || estado.aberto) return;
            estado.aberto = true;
            montarLista();
            lista.hidden = false;
            posicionar();
            input.setAttribute('aria-expanded', 'true');
        }

        function fechar() {
            estado.aberto = false;
            estado.editando = false;
            lista.hidden = true;
            input.setAttribute('aria-expanded', 'false');
        }

        function escolher(indice) {
            const mudou = select.selectedIndex !== indice;
            descIndex.set.call(select, indice);
            fechar();
            sincronizar();
            if (mudou) {
                select.dispatchEvent(new Event('input', { bubbles: true }));
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        input.addEventListener('focus', () => { input.select(); abrir(); });
        input.addEventListener('click', () => { if (!estado.aberto) abrir(); });
        input.addEventListener('input', () => {
            estado.editando = true;
            if (!estado.aberto) { estado.aberto = true; lista.hidden = false; input.setAttribute('aria-expanded', 'true'); }
            montarLista();
            posicionar();
        });
        input.addEventListener('keydown', evento => {
            if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
                evento.preventDefault();
                if (!estado.aberto) { abrir(); return; }
                const passo = evento.key === 'ArrowDown' ? 1 : -1;
                let proximo = estado.ativo;
                do { proximo += passo; } while (estado.itens[proximo] && estado.itens[proximo].desabilitado);
                if (estado.itens[proximo]) definirAtivo(proximo, true);
            } else if (evento.key === 'Enter') {
                if (estado.aberto && estado.itens[estado.ativo]) { evento.preventDefault(); escolher(estado.itens[estado.ativo].indice); }
            } else if (evento.key === 'Escape') {
                if (estado.aberto) { evento.stopPropagation(); fechar(); sincronizar(); }
            } else if (evento.key === 'Tab') {
                fechar();
            }
        });
        input.addEventListener('blur', () => {
            // Pequena espera para o clique em um item acontecer antes de fechar.
            setTimeout(() => { if (document.activeElement !== input) { fechar(); sincronizar(); } }, 120);
        });
        lista.addEventListener('mousedown', evento => evento.preventDefault()); // não tira o foco do campo
        lista.addEventListener('click', evento => {
            const li = evento.target.closest('.cbx-item');
            if (!li || li.classList.contains('desabilitado')) return;
            escolher(Number(li.dataset.indice));
        });
        lista.addEventListener('mousemove', evento => {
            const li = evento.target.closest('.cbx-item');
            if (!li) return;
            const posicao = estado.itens.findIndex(i => i.li === li);
            if (posicao !== estado.ativo && !estado.itens[posicao].desabilitado) definirAtivo(posicao, false);
        });

        // Clicar no <label for="..."> deve focar o campo visível.
        if (select.id) {
            document.querySelectorAll(`label[for="${select.id}"]`).forEach(label =>
                label.addEventListener('click', evento => { evento.preventDefault(); input.focus(); }));
        }

        // O código da página continua usando o select: value, selectedIndex e focus() passam a atualizar o campo.
        Object.defineProperty(select, 'value', {
            configurable: true,
            get() { return descValue.get.call(this); },
            set(valor) { descValue.set.call(this, valor); sincronizar(); }
        });
        Object.defineProperty(select, 'selectedIndex', {
            configurable: true,
            get() { return descIndex.get.call(this); },
            set(valor) { descIndex.set.call(this, valor); sincronizar(); }
        });
        select.focus = () => input.focus();

        select.addEventListener('change', sincronizar);
        sincronizar();
    }

    function aprimorarTodos(raiz) {
        if (raiz.nodeType !== 1) return;
        if (raiz.tagName === 'SELECT') aprimorar(raiz);
        raiz.querySelectorAll && raiz.querySelectorAll('select').forEach(aprimorar);
    }

    // Mantém o campo em dia quando o código da página troca as opções ou habilita/desabilita o select.
    const pendentes = new Set();
    let agendado = false;
    function agendarSincronia(select) {
        pendentes.add(select);
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => {
            agendado = false;
            pendentes.forEach(s => s._cbx && s._cbx.sincronizar());
            pendentes.clear();
        });
    }

    function iniciar() {
        aprimorarTodos(document.body);
        new MutationObserver(mutacoes => {
            for (const m of mutacoes) {
                if (m.type === 'childList') {
                    m.addedNodes.forEach(aprimorarTodos);
                    const alvo = m.target.closest && m.target.closest('select');
                    if (alvo && alvo._cbx) agendarSincronia(alvo);
                } else if (m.type === 'attributes' && m.target.tagName === 'SELECT' && m.target._cbx) {
                    agendarSincronia(m.target);
                }
            }
        }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'required'] });

        // Lista aberta acompanha o campo quando a página rola ou a janela muda de tamanho.
        const reposicionar = evento => {
            document.querySelectorAll('select.cbx-oculto').forEach(sel => {
                if (sel._cbx && sel._cbx.aberto && !(evento && evento.target && evento.target.classList && evento.target.classList.contains('cbx-lista'))) sel._cbx.posicionar();
            });
        };
        window.addEventListener('scroll', reposicionar, true);
        window.addEventListener('resize', reposicionar);

        document.addEventListener('reset', evento => {
            evento.target.querySelectorAll && evento.target.querySelectorAll('select').forEach(s => s._cbx && setTimeout(() => s._cbx.sincronizar(), 0));
        }, true);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
