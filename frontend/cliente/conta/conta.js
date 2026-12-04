const API = 'http://localhost:3001';

const formConta = document.getElementById('formConta');
const mensagemConta = document.getElementById('mensagemConta');
const botaoAlterar = document.getElementById('botaoAlterar');
const botaoCancelar = document.getElementById('botaoCancelar');
const botaoConfirmar = document.getElementById('botaoConfirmar');

const modalSenha = document.getElementById('modalSenha');
const senhaAtual = document.getElementById('senhaAtual');
const mensagemSenha = document.getElementById('mensagemSenha');
const botaoValidarSenha = document.getElementById('botaoValidarSenha');

const token = sessionStorage.getItem('token');
const perfil = sessionStorage.getItem('perfil');

let dadosOriginais = null;

if (!token || perfil !== 'cliente') {
    alert('Faça o login como cliente para acessar sua conta.');
    window.location.href = '../login/login.html';
} else {
    carregarDadosPessoa();
}

// Busca os dados usando o CPF que está guardado no token.
// O backend identifica a pessoa autenticada, sem confiar em um CPF enviado pela página.
async function carregarDadosPessoa() {
    try {
        mensagemConta.textContent = 'Carregando seus dados...';

        const resposta = await fetch(`${API}/conta`, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const dados = await resposta.json();

        if (!resposta.ok || !dados.pessoa) {
            throw new Error(dados.mensagem || 'Não foi possível carregar seus dados.');
        }

        preencherFormulario(dados.pessoa);
        mensagemConta.textContent = '';
    } catch (erro) {
        console.error('Erro ao carregar conta:', erro);
        mensagemConta.textContent = erro.message || 'Erro ao carregar os dados da conta.';
    }
}

function preencherFormulario(pessoa) {
    dadosOriginais = {
        nome_pessoa: pessoa.nome_pessoa || '',
        cpf_pessoa: pessoa.cpf_pessoa || '',
        data_nascimento_pessoa: pessoa.data_nascimento_pessoa
            ? String(pessoa.data_nascimento_pessoa).slice(0, 10)
            : '',
        email_pessoa: pessoa.email_pessoa || '',
        telefone_pessoa: pessoa.telefone_pessoa || ''
    };

    document.getElementById('nome').value = dadosOriginais.nome_pessoa;
    document.getElementById('cpf').value = dadosOriginais.cpf_pessoa;
    document.getElementById('nascimento').value = dadosOriginais.data_nascimento_pessoa;
    document.getElementById('email').value = dadosOriginais.email_pessoa;
    document.getElementById('telefone').value = formatarTelefone(dadosOriginais.telefone_pessoa);
}

// Mesma regra do backend: DDD + número (10 dígitos fixo / 11 celular começando com 9).
function telefoneValido(valor) {
    const d = String(valor || '').replace(/\D/g, '');
    if (!/^[1-9][1-9]\d{8,9}$/.test(d)) return false;
    return d.length === 10 ? /^\d{2}[2-5]/.test(d) : d[2] === '9';
}

function mascararTelefone(valor) {
    const t = String(valor || '').replace(/\D/g, '').slice(0, 11);
    if (t.length <= 2) return t;
    if (t.length <= 6) return `(${t.slice(0, 2)}) ${t.slice(2)}`;
    // 11 dígitos (celular) = 5+4; até 10 dígitos (fixo ou ainda digitando) = 4+resto.
    const corte = t.length === 11 ? 7 : 6;
    return `(${t.slice(0, 2)}) ${t.slice(2, corte)}-${t.slice(corte)}`;
}

function formatarTelefone(valor) {
    return mascararTelefone(String(valor || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''));
}

document.getElementById('telefone').addEventListener('input', evento => {
    evento.target.value = mascararTelefone(evento.target.value);
});

// Mesma regra do backend: só letras (com acentos) e espaços; cada palavra começa com letra maiúscula.
function formatarNome(valor) {
    return String(valor ?? '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('pt-BR')
        .replace(/(^|\s)(\p{L})/gu, (trecho, inicio, letra) => inicio + letra.toLocaleUpperCase('pt-BR'));
}

function nomeValido(nome) {
    return /^\p{L}+(?: \p{L}+)*$/u.test(nome);
}

// Enquanto digita: tira tudo que não é letra/espaço e põe a 1ª letra de cada palavra em maiúscula,
// mantendo o cursor no lugar.
function mascararNome(campo) {
    const limpar = texto => texto
        .normalize('NFC')
        .replace(/[^\p{L} ]/gu, '')
        .replace(/ {2,}/g, ' ')
        .replace(/^ /, '')
        .toLocaleLowerCase('pt-BR')
        .replace(/(^|\s)(\p{L})/gu, (trecho, inicio, letra) => inicio + letra.toLocaleUpperCase('pt-BR'));
    const cursor = campo.selectionStart ?? campo.value.length;
    const novoCursor = limpar(campo.value.slice(0, cursor)).length;
    campo.value = limpar(campo.value);
    campo.setSelectionRange(novoCursor, novoCursor);
}

document.getElementById('nome').addEventListener('input', evento => mascararNome(evento.target));

function obterDadosFormulario() {
    return {
        nome_pessoa: formatarNome(document.getElementById('nome').value),
        data_nascimento_pessoa: document.getElementById('nascimento').value || null,
        email_pessoa: document.getElementById('email').value.trim(),
        telefone_pessoa: document.getElementById('telefone').value.replace(/\D/g, '')
    };
}

function definirEdicao(ativa) {
    ['nome', 'nascimento', 'email', 'telefone'].forEach(id => {
        document.getElementById(id).disabled = !ativa;
    });

    botaoAlterar.hidden = ativa;
    botaoCancelar.hidden = !ativa;
    botaoConfirmar.hidden = !ativa;

    if (ativa) {
        mensagemConta.textContent = 'Altere os campos desejados e clique em confirmar.';
    } else {
        mensagemConta.textContent = '';
    }
}

botaoAlterar.addEventListener('click', () => {
    mensagemConta.textContent = '';
    definirEdicao(true);
});

botaoCancelar.addEventListener('click', () => {
    if (dadosOriginais) preencherFormulario(dadosOriginais);
    definirEdicao(false);
});

formConta.addEventListener('submit', evento => {
    evento.preventDefault();

    if (!formConta.reportValidity()) return;

    const dados = obterDadosFormulario();
    if (!dados.nome_pessoa || !dados.email_pessoa) {
        mensagemConta.textContent = 'Preencha nome e e-mail.';
        return;
    }

    if (!nomeValido(dados.nome_pessoa)) {
        mensagemConta.textContent = 'Digite o nome usando apenas letras.';
        document.getElementById('nome').focus();
        return;
    }

    if (!telefoneValido(dados.telefone_pessoa)) {
        mensagemConta.textContent = 'Informe um telefone válido com DDD, por exemplo (44) 99999-9999.';
        document.getElementById('telefone').focus();
        return;
    }

    mensagemSenha.textContent = '';
    senhaAtual.value = '';
    modalSenha.hidden = false;
    senhaAtual.focus();
});

function fecharModalSenha() {
    modalSenha.hidden = true;
    mensagemSenha.textContent = '';
    senhaAtual.value = '';
}

document.getElementById('botaoVoltarSenha').addEventListener('click', fecharModalSenha);

document.querySelectorAll('[data-fechar-senha]').forEach(elemento => {
    elemento.addEventListener('click', fecharModalSenha);
});

// Confirma a senha no backend e, se estiver correta, atualiza os dados.
botaoValidarSenha.addEventListener('click', salvarAlteracoes);

senhaAtual.addEventListener('keydown', evento => {
    if (evento.key === 'Enter') salvarAlteracoes();
});

async function salvarAlteracoes() {
    const senha = senhaAtual.value;

    if (!senha) {
        mensagemSenha.textContent = 'Digite sua senha atual.';
        senhaAtual.focus();
        return;
    }

    botaoValidarSenha.disabled = true;
    botaoValidarSenha.textContent = 'Salvando...';
    mensagemSenha.textContent = '';

    try {
        const resposta = await fetch(`${API}/conta`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                ...obterDadosFormulario(),
                senha_atual: senha
            })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            mensagemSenha.textContent = dados.mensagem || 'Não foi possível atualizar seus dados.';
            return;
        }

        preencherFormulario(dados.pessoa);

        // Mantém os dados básicos da sessão sincronizados com o cadastro atualizado.
        const clienteSessao = JSON.parse(sessionStorage.getItem('cliente') || '{}');
        sessionStorage.setItem('cliente', JSON.stringify({
            ...clienteSessao,
            cpf_pessoa: dados.pessoa.cpf_pessoa,
            nome_pessoa: dados.pessoa.nome_pessoa,
            email_pessoa: dados.pessoa.email_pessoa
        }));

        fecharModalSenha();
        definirEdicao(false);
        mensagemConta.textContent = dados.mensagem || 'Dados atualizados com sucesso!';
    } catch (erro) {
        console.error('Erro ao atualizar conta:', erro);
        mensagemSenha.textContent = 'Não foi possível conectar ao servidor.';
    } finally {
        botaoValidarSenha.disabled = false;
        botaoValidarSenha.textContent = 'Confirmar';
    }
}

document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && !modalSenha.hidden) fecharModalSenha();
});


/* ---------------- Meus endereços ---------------- */
const listaEnderecos = document.getElementById('listaEnderecos');
const formEnderecoEl = document.getElementById('formEndereco');
const mensagemEnderecos = document.getElementById('mensagemEnderecos');
const botaoNovoEndereco = document.getElementById('botaoNovoEndereco');
const botaoSalvarEndereco = document.getElementById('botaoSalvarEndereco');
const formEndereco = EnderecoForm.criar(document.getElementById('campoEndereco'), { api: API });
let enderecos = [];
let enderecoEmEdicao = null; // id do endereço em edição (null = novo)

const cabecalhoAuth = { Authorization: `Bearer ${token}` };
const escaparHTML = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function carregarEnderecos() {
    try {
        const resposta = await fetch(`${API}/endereco/meus`, { headers: cabecalhoAuth });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.mensagem || 'Não foi possível carregar seus endereços.');
        enderecos = dados.enderecos;
        renderizarEnderecos();
    } catch (erro) {
        listaEnderecos.innerHTML = '';
        mensagemEnderecos.textContent = erro.message;
    }
}

function renderizarEnderecos() {
    if (!enderecos.length) {
        listaEnderecos.innerHTML = '<p class="sem-enderecos">Você ainda não tem endereços cadastrados. Cadastre um para poder escolher entrega.</p>';
        return;
    }
    listaEnderecos.innerHTML = enderecos.map(e => `
        <article class="cartao-endereco">
            <div>
                <strong>${escaparHTML(e.rua)}, ${escaparHTML(e.numero)}${e.complemento ? ` - ${escaparHTML(e.complemento)}` : ''}</strong>
                <span>${escaparHTML(e.bairro)} · ${escaparHTML(e.cidade)}/${escaparHTML(e.estado)}</span>
                <small>CEP ${escaparHTML(String(e.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2'))}</small>
            </div>
            <div class="acoes-endereco">
                <button type="button" class="botao-secundario" data-editar="${e.id_endereco}">Editar</button>
                <button type="button" class="botao-secundario botao-excluir" data-excluir="${e.id_endereco}">Excluir</button>
            </div>
        </article>`).join('');
}

function abrirFormEndereco(endereco) {
    enderecoEmEdicao = endereco ? endereco.id_endereco : null;
    document.getElementById('tituloFormEndereco').textContent = endereco ? 'Editar endereço' : 'Novo endereço';
    if (endereco) formEndereco.preencher(endereco); else formEndereco.limpar();
    formEnderecoEl.hidden = false;
    botaoNovoEndereco.hidden = true;
    mensagemEnderecos.textContent = '';
    formEndereco.focar();
}

function fecharFormEndereco() {
    formEnderecoEl.hidden = true;
    botaoNovoEndereco.hidden = false;
    enderecoEmEdicao = null;
    formEndereco.limpar();
}

botaoNovoEndereco.addEventListener('click', () => abrirFormEndereco(null));
document.getElementById('botaoCancelarEndereco').addEventListener('click', fecharFormEndereco);

formEnderecoEl.addEventListener('submit', async evento => {
    evento.preventDefault();
    const dados = formEndereco.obterDados();
    if (!dados) return;
    botaoSalvarEndereco.disabled = true;
    try {
        const url = enderecoEmEdicao ? `${API}/endereco/meus/${enderecoEmEdicao}` : `${API}/endereco/meus`;
        const resposta = await fetch(url, {
            method: enderecoEmEdicao ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json', ...cabecalhoAuth },
            body: JSON.stringify(dados)
        });
        const resultado = await resposta.json();
        if (!resposta.ok) throw new Error(resultado.mensagem || 'Não foi possível salvar o endereço.');
        fecharFormEndereco();
        await carregarEnderecos();
        mensagemEnderecos.textContent = resultado.mensagem || 'Endereço salvo.';
    } catch (erro) {
        mensagemEnderecos.textContent = erro.message;
    } finally {
        botaoSalvarEndereco.disabled = false;
    }
});

listaEnderecos.addEventListener('click', async evento => {
    const editar = evento.target.closest('[data-editar]');
    const excluir = evento.target.closest('[data-excluir]');
    if (editar) {
        const e = enderecos.find(x => String(x.id_endereco) === editar.dataset.editar);
        if (e) abrirFormEndereco(e);
    } else if (excluir) {
        if (!confirm('Excluir este endereço?')) return;
        try {
            const resposta = await fetch(`${API}/endereco/meus/${excluir.dataset.excluir}`, { method: 'DELETE', headers: cabecalhoAuth });
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.mensagem || 'Não foi possível excluir o endereço.');
            await carregarEnderecos();
            mensagemEnderecos.textContent = resultado.mensagem || 'Endereço excluído.';
        } catch (erro) { mensagemEnderecos.textContent = erro.message; }
    }
});

if (token && perfil === 'cliente') carregarEnderecos();
