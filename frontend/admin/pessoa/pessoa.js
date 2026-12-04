const API_BASE_URL = 'http://localhost:3001';
let currentPersonId = null;
let operacao = null;

// Elementos do DOM
const form = document.getElementById('pessoaForm');
const searchId = document.getElementById('searchId');
const btnBuscar = document.getElementById('btnBuscar');
const btnIncluir = document.getElementById('btnIncluir');
const btnAlterar = document.getElementById('btnAlterar');
const btnExcluir = document.getElementById('btnExcluir');
const btnCancelar = document.getElementById('btnCancelar');
const btnSalvar = document.getElementById('btnSalvar');
const pessoasTableBody = document.getElementById('pessoasTableBody');
const messageContainer = document.getElementById('messageContainer');
const inputNome = document.getElementById('nome_pessoa');
const inputTelefone = document.getElementById('telefone_pessoa');
// Endereços: o 1º endereço é informado ao incluir; depois a pessoa pode ter quantos precisar (alterar).
const formEnderecoPessoa = EnderecoForm.criar(document.getElementById('enderecoPessoaCampos'), { api: API_BASE_URL });
const formEnderecoGerencia = EnderecoForm.criar(document.getElementById('enderecoGerenciaCampos'), { api: API_BASE_URL });
const blocoEnderecoNovo = document.getElementById('blocoEnderecoNovo');
const blocoEnderecosPessoa = document.getElementById('blocoEnderecosPessoa');
const listaEnderecosPessoa = document.getElementById('listaEnderecosPessoa');
const btnNovoEnderecoPessoa = document.getElementById('btnNovoEnderecoPessoa');
const formEnderecoGerenciaEl = document.getElementById('formEnderecoGerencia');
let enderecosPessoa = [];
let enderecoPessoaEmEdicao = null;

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

function escapeHtml(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}


// Carregar lista de pessoas e popular menu de cargos ao inicializar
document.addEventListener('DOMContentLoaded', () => {
    carregarPessoas();
    popularCargosSelect();
});


// Event Listeners
btnBuscar.addEventListener('click', buscarPessoa);
btnIncluir.addEventListener('click', incluirPessoa);
btnAlterar.addEventListener('click', alterarPessoa);
btnExcluir.addEventListener('click', excluirPessoa);
btnCancelar.addEventListener('click', cancelarOperacao);
btnSalvar.addEventListener('click', salvarOperacao);

function formatarNomeAdmin(valor) {
    return String(valor || '').normalize('NFC').replace(/[^\p{L} ]/gu, '').replace(/\s+/g, ' ')
        .toLocaleLowerCase('pt-BR').replace(/(^|\s)(\p{L})/gu, (m, espaco, letra) => espaco + letra.toLocaleUpperCase('pt-BR'));
}
inputNome.addEventListener('input', function () { this.value = formatarNomeAdmin(this.value); });
// ---- Endereços da pessoa ----
async function carregarEnderecosPessoa(cpf) {
    try {
        const resposta = await fetch(`${API_BASE_URL}/endereco/pessoa/${cpf}`);
        const dados = await resposta.json();
        enderecosPessoa = resposta.ok && dados.sucesso ? dados.enderecos : [];
    } catch (erro) { console.error('Erro ao carregar endereços:', erro); enderecosPessoa = []; }
}

function renderizarEnderecosPessoa(editavel) {
    blocoEnderecoNovo.hidden = true;
    blocoEnderecosPessoa.hidden = false;
    btnNovoEnderecoPessoa.hidden = !editavel;
    if (!editavel) formEnderecoGerenciaEl.hidden = true;
    listaEnderecosPessoa.innerHTML = enderecosPessoa.length ? enderecosPessoa.map(e => `
        <div class="endereco-pessoa-item">
            <span>${escapeHtml(e.texto)}</span>
            ${editavel ? `<span class="endereco-pessoa-acoes">
                <button type="button" class="btn-secondary" data-editar-endereco="${e.id_endereco}">Editar</button>
                <button type="button" class="btn-danger" data-excluir-endereco="${e.id_endereco}">Excluir</button></span>` : ''}
        </div>`).join('') : '<p>Nenhum endereço cadastrado.</p>';
}

function esconderBlocosEndereco() {
    blocoEnderecoNovo.hidden = true;
    blocoEnderecosPessoa.hidden = true;
    formEnderecoGerenciaEl.hidden = true;
    enderecosPessoa = [];
    enderecoPessoaEmEdicao = null;
}

function abrirFormEnderecoGerencia(endereco) {
    enderecoPessoaEmEdicao = endereco ? endereco.id_endereco : null;
    document.getElementById('tituloEnderecoGerencia').textContent = endereco ? 'Editar endereço' : 'Novo endereço';
    if (endereco) formEnderecoGerencia.preencher(endereco); else formEnderecoGerencia.limpar();
    formEnderecoGerenciaEl.hidden = false;
    formEnderecoGerencia.focar();
}

btnNovoEnderecoPessoa.addEventListener('click', () => abrirFormEnderecoGerencia(null));
document.getElementById('btnCancelarEnderecoPessoa').addEventListener('click', () => { formEnderecoGerenciaEl.hidden = true; formEnderecoGerencia.limpar(); });

document.getElementById('btnSalvarEnderecoPessoa').addEventListener('click', async () => {
    const dados = formEnderecoGerencia.obterDados();
    if (!dados) return;
    try {
        const url = enderecoPessoaEmEdicao ? `${API_BASE_URL}/endereco/pessoa/${currentPersonId}/${enderecoPessoaEmEdicao}` : `${API_BASE_URL}/endereco/pessoa/${currentPersonId}`;
        const resposta = await fetch(url, { method: enderecoPessoaEmEdicao ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) });
        const resultado = await resposta.json();
        if (!resposta.ok) throw new Error(resultado.mensagem || 'Não foi possível salvar o endereço.');
        formEnderecoGerenciaEl.hidden = true; formEnderecoGerencia.limpar();
        await carregarEnderecosPessoa(currentPersonId);
        renderizarEnderecosPessoa(true);
        carregarPessoas();
        mostrarMensagem(resultado.mensagem || 'Endereço salvo.', 'success');
    } catch (erro) { mostrarMensagem(erro.message, 'error'); }
});

listaEnderecosPessoa.addEventListener('click', async evento => {
    const editar = evento.target.closest('[data-editar-endereco]');
    const excluir = evento.target.closest('[data-excluir-endereco]');
    if (editar) {
        const e = enderecosPessoa.find(x => String(x.id_endereco) === editar.dataset.editarEndereco);
        if (e) abrirFormEnderecoGerencia(e);
    } else if (excluir) {
        if (!confirm('Excluir este endereço?')) return;
        try {
            const resposta = await fetch(`${API_BASE_URL}/endereco/pessoa/${currentPersonId}/${excluir.dataset.excluirEndereco}`, { method: 'DELETE' });
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.mensagem || 'Não foi possível excluir o endereço.');
            await carregarEnderecosPessoa(currentPersonId);
            renderizarEnderecosPessoa(true);
            carregarPessoas();
            mostrarMensagem(resultado.mensagem || 'Endereço excluído.', 'success');
        } catch (erro) { mostrarMensagem(erro.message, 'error'); }
    }
});

inputTelefone.addEventListener('input', function () {
    this.value = mascararTelefone(this.value);
});

searchId.addEventListener('input', function () {
    this.value = this.value.replace(/\D/g, '').slice(0, 11);
});

mostrarBotoes(true, false, false, false, false, false);
bloquearCampos(false);

function mostrarMensagem(texto, tipo = 'info') {
    messageContainer.innerHTML = `<div class="message ${tipo}">${texto}</div>`;
    setTimeout(() => {
        messageContainer.innerHTML = '';
    }, 3000);
}

function bloquearCampos(bloquearPrimeiro) {
    const inputs = document.querySelectorAll('input, select, checkbox');
    inputs.forEach((input, index) => {
        if (index === 0) {
            input.disabled = bloquearPrimeiro;
        } else {
            input.disabled = !bloquearPrimeiro;
        }
    });
}

function limparFormulario() {
    form.reset();
    document.getElementById('checkboxFuncionario').checked = false;
    document.getElementById('salario_funcionario').value = '';
    document.getElementById('cargo_id_cargo').value = '';
    document.getElementById('porcentagem_comissao_funcionario').value = '';

    document.getElementById('checkboxCliente').checked = false;
    document.getElementById('renda_cliente').value = '';
    document.getElementById('data_cadastro_cliente').value = '';

    formEnderecoPessoa.limpar();
    formEnderecoGerencia.limpar();
    esconderBlocosEndereco();
}

function mostrarBotoes(btBuscar, btIncluir, btAlterar, btExcluir, btSalvar, btCancelar) {
    btnBuscar.style.display = btBuscar ? 'inline-block' : 'none';
    btnIncluir.style.display = btIncluir ? 'inline-block' : 'none';
    btnAlterar.style.display = btAlterar ? 'inline-block' : 'none';
    btnExcluir.style.display = btExcluir ? 'inline-block' : 'none';
    btnSalvar.style.display = btSalvar ? 'inline-block' : 'none';
    btnCancelar.style.display = btCancelar ? 'inline-block' : 'none';
}

function formatarData(dataString) {
    if (!dataString) return '';

    const data = String(dataString).split('T')[0];
    const partes = data.split('-');

    if (partes.length !== 3) return '';

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function converterDataParaISO(dataString) {
    // O banco usa o tipo DATE. Mantemos YYYY-MM-DD para evitar
    // alterações de dia causadas pelo fuso horário.
    return dataString || null;
}

function converterDataParaFormatoYYYYMMDD(dataString) {
    if (!dataString || typeof dataString !== 'string') {
        return '';
    }

    return dataString.split('T')[0];
}

async function funcaoEhFuncionario(pessoaId) {
    try {
        const response = await fetch(`${API_BASE_URL}/funcionario/${pessoaId}`);
        const data = await response.json();

        if (response.ok && data.sucesso && data.funcionario) {
            return {
                ehFuncionario: true,
                salario_funcionario: data.funcionario.salario_funcionario,
                cargo_id_cargo: data.funcionario.cargo_id_cargo,
                porcentagem_comissao_funcionario: data.funcionario.porcentagem_comissao_funcionario
            };
        }
        return { ehFuncionario: false };
    } catch (error) {
        console.error('Erro ao verificar se é funcionario:', error);
        return { ehFuncionario: false };
    }
}

async function funcaoEhCliente(pessoaId) {
    try {
        const response = await fetch(`${API_BASE_URL}/cliente/${pessoaId}`);
        const data = await response.json();

        if (response.ok && (data.sucesso ? data.cliente : data)) {
            const clienteObj = data.cliente || data;
            return {
                ehCliente: true,
                renda_cliente: clienteObj.renda_cliente,
                data_cadastro_cliente: clienteObj.data_cadastro_cliente
            };
        }
        return { ehCliente: false };
    } catch (error) {
        console.error('Erro ao verificar se é cliente:', error);
        return { ehCliente: false };
    }
}



async function buscarPessoa() {
    const id = searchId.value.trim();

    if (!id) {
        mostrarMensagem('Digite um CPF para buscar', 'warning');
        return;
    }

    // Bloqueia o CPF imediatamente após clicar em Buscar
    searchId.disabled = true;
    searchId.readOnly = true;

    try {
        const response = await fetch(`${API_BASE_URL}/pessoa/${id}`);
        const data = await response.json();

        if (response.ok && data.sucesso) {
            preencherFormulario(data.pessoa);
            mostrarBotoes(true, false, true, true, false, false);
            mostrarMensagem('Pessoa encontrada!', 'success');

        } else {
            limparFormulario();

            // Coloca o CPF novamente depois do reset
            searchId.value = id;

            // Garante que o CPF continue bloqueado
            searchId.disabled = true;
            searchId.readOnly = true;

            mostrarBotoes(true, true, false, false, false, false);
            mostrarMensagem('Pessoa não encontrada. Você pode incluir uma nova pessoa.', 'info');
        }

    } catch (error) {
        console.error('Erro:', error);
        mostrarMensagem('Erro ao buscar pessoa', 'error');

        // Continua bloqueado mesmo se der erro
        searchId.disabled = true;
        searchId.readOnly = true;
    }
}


async function preencherFormulario(pessoa) {
    currentPersonId = pessoa.cpf_pessoa;
    searchId.value = pessoa.cpf_pessoa;
    document.getElementById('nome_pessoa').value = pessoa.nome_pessoa || '';

    if (pessoa.data_nascimento_pessoa) {
        const dataFormatada = converterDataParaFormatoYYYYMMDD(pessoa.data_nascimento_pessoa);
        document.getElementById('data_nascimento').value = dataFormatada;
    } else {
        document.getElementById('data_nascimento').value = '';
    }
    await carregarEnderecosPessoa(pessoa.cpf_pessoa);
    renderizarEnderecosPessoa(false); // só consulta; os botões de editar aparecem em "Alterar"
    inputTelefone.value = mascararTelefone(pessoa.telefone_pessoa);
    document.getElementById('email_pessoa').value = pessoa.email_pessoa || '';

    // Verifica funcionário
    const ehFunc = await funcaoEhFuncionario(currentPersonId);
    if (ehFunc.ehFuncionario) {
        document.getElementById('checkboxFuncionario').checked = true;
        document.getElementById('cargo_id_cargo').value = ehFunc.cargo_id_cargo;
        document.getElementById('salario_funcionario').value = ehFunc.salario_funcionario;
        document.getElementById('porcentagem_comissao_funcionario').value = ehFunc.porcentagem_comissao_funcionario;
    } else {
        document.getElementById('checkboxFuncionario').checked = false;
        document.getElementById('cargo_id_cargo').value = '';
        document.getElementById('salario_funcionario').value = '';
        document.getElementById('porcentagem_comissao_funcionario').value = '';
    }

    // Verifica cliente
    const ehCli = await funcaoEhCliente(currentPersonId);
    if (ehCli.ehCliente) {
        document.getElementById('checkboxCliente').checked = true;
        document.getElementById('renda_cliente').value = ehCli.renda_cliente;
        document.getElementById('data_cadastro_cliente').value = converterDataParaFormatoYYYYMMDD(ehCli.data_cadastro_cliente);
    } else {
        document.getElementById('checkboxCliente').checked = false;
        document.getElementById('renda_cliente').value = '';
        document.getElementById('data_cadastro_cliente').value = '';
    }
}

async function incluirPessoa() {
    mostrarMensagem('Digite os dados!', 'success');
    currentPersonId = searchId.value;
    limparFormulario();
    searchId.value = currentPersonId;
    bloquearCampos(true);
    blocoEnderecosPessoa.hidden = true;
    blocoEnderecoNovo.hidden = false;

    mostrarBotoes(false, false, false, false, true, true);
    document.getElementById('nome_pessoa').focus();
    operacao = 'incluir';
}

async function alterarPessoa() {
    mostrarMensagem('Digite os dados!', 'success');
    bloquearCampos(true);
    renderizarEnderecosPessoa(true);

    mostrarBotoes(false, false, false, false, true, true);
    document.getElementById('nome_pessoa').focus();
    operacao = 'alterar';
}

async function excluirPessoa() {
    mostrarMensagem('Excluindo pessoa...', 'info');
    currentPersonId = searchId.value;
    searchId.disabled = true;
    bloquearCampos(false);
    mostrarBotoes(false, false, false, false, true, true);
    operacao = 'excluir';
}

async function salvarOperacao() {


    const formData = new FormData(form);
    const cpf = searchId.value.trim();
    const pessoa = {
        cpf_pessoa: cpf,
        nome_pessoa: formData.get('nome_pessoa'),
        data_nascimento_pessoa: converterDataParaISO(formData.get('data_nascimento')) || null,
        telefone_pessoa: String(formData.get('telefone_pessoa') || '').replace(/\D/g, ''),
        email_pessoa: formData.get('email_pessoa')
    };

    if (operacao === 'incluir') {
        const enderecoNovo = formEnderecoPessoa.obterDados();
        if (!enderecoNovo) { mostrarMensagem('Preencha o endereço: CEP, número, rua, bairro, cidade e estado.', 'warning'); return; }
        pessoa.endereco = enderecoNovo;
    }
    pessoa.nome_pessoa = formatarNomeAdmin(pessoa.nome_pessoa);
    if (cpf.length !== 11) {
        mostrarMensagem('O CPF deve ter exatamente 11 dígitos.', 'warning');
        return;
    }

    if ((operacao === 'incluir' || operacao === 'alterar') && !telefoneValido(pessoa.telefone_pessoa)) {
        mostrarMensagem('Informe um telefone válido com DDD, por exemplo (44) 99999-9999.', 'warning');
        inputTelefone.focus();
        return;
    }

    let funcionario = null;
    if (document.getElementById('checkboxFuncionario').checked) {
        funcionario = {
            pessoa_cpf_pessoa: pessoa.cpf_pessoa,
            salario_funcionario: document.getElementById('salario_funcionario').value,
            cargo_id_cargo: parseInt(document.getElementById('cargo_id_cargo').value, 10),
            porcentagem_comissao_funcionario: document.getElementById('porcentagem_comissao_funcionario').value
        };
    }
    const caminhoFunc = `${API_BASE_URL}/funcionario/${currentPersonId}`;

    let cliente = null;
    if (document.getElementById('checkboxCliente').checked) {
        cliente = {
            pessoa_cpf_pessoa: pessoa.cpf_pessoa,
            renda_cliente: document.getElementById('renda_cliente').value,
            data_cadastro_cliente: document.getElementById('data_cadastro_cliente').value || null
        };
    }
    const caminhoCliente = `${API_BASE_URL}/cliente/${currentPersonId}`;

    try {
        let respPessoa = null;
        switch (operacao) {
            case 'incluir':
                respPessoa = await fetch(`${API_BASE_URL}/pessoa`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(pessoa)
                });
                const dataPessoaInc = await respPessoa.json();

                if (!dataPessoaInc.sucesso) {
                    throw new Error('Erro ao criar pessoa: ' + (dataPessoaInc.mensagem || respPessoa.status));
                }

                if (funcionario) {
                    const respFuncionario = await fetch(`${API_BASE_URL}/funcionario`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(funcionario)
                    });
                    const dataFuncionario = await respFuncionario.json().catch(() => ({}));

                    if (!respFuncionario.ok || dataFuncionario.sucesso === false) {
                        throw new Error(dataFuncionario.mensagem || 'Erro ao cadastrar funcionário.');
                    }
                }

                if (cliente) {
                    const respCliente = await fetch(`${API_BASE_URL}/cliente`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(cliente)
                    });
                    const dataCliente = await respCliente.json().catch(() => ({}));

                    if (!respCliente.ok || dataCliente.sucesso === false) {
                        throw new Error(dataCliente.mensagem || dataCliente.error || 'Erro ao cadastrar cliente.');
                    }
                }

                mostrarMensagem('Pessoa incluída com sucesso!', 'success');
                limparFormulario();
                carregarPessoas();
                break;

            case 'alterar':
                respPessoa = await fetch(`${API_BASE_URL}/pessoa/${currentPersonId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(pessoa)
                });
                const dataPessoaAlt = await respPessoa.json();
                if (!dataPessoaAlt.sucesso) {
                    throw new Error('Erro ao alterar pessoa: ' + (dataPessoaAlt.mensagem || respPessoa.status));
                }

                // Trata Cliente
                if (document.getElementById('checkboxCliente').checked) {
                    const respVerifCli = await fetch(caminhoCliente);
                    if (respVerifCli.status === 404) {
                        await fetch(`${API_BASE_URL}/cliente`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(cliente)
                        });
                    } else {
                        await fetch(caminhoCliente, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(cliente)
                        });
                    }
                } else {
                    try {
                        const respCli = await fetch(caminhoCliente, { method: 'DELETE' });
                        const dataCli = await respCli.json().catch(() => ({}));
                        if (respCli.status === 409 || dataCli.sucesso === false) {
                            alert(dataCli.mensagem || 'Não foi possível remover o cliente');
                            document.getElementById('checkboxCliente').checked = true;
                        }
                    } catch (error) {
                        console.error('Erro ao excluir cliente:', error);
                    }
                }

                // Trata Funcionário
                if (document.getElementById('checkboxFuncionario').checked) {
                    const respVerifFunc = await fetch(caminhoFunc);
                    const dataVerifFunc = await respVerifFunc.json().catch(() => ({}));

                    if (respVerifFunc.status === 404 || !dataVerifFunc.sucesso) {
                        await fetch(`${API_BASE_URL}/funcionario`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(funcionario)
                        });
                    } else {
                        await fetch(caminhoFunc, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(funcionario)
                        });
                    }
                } else {
                    const respVerifFunc = await fetch(caminhoFunc);
                    const dataVerifFunc = await respVerifFunc.json().catch(() => ({}));
                    if (respVerifFunc.status === 200 && dataVerifFunc.sucesso) {
                        await fetch(caminhoFunc, { method: 'DELETE' });
                    }
                }

                mostrarMensagem('Pessoa alterada com sucesso!', 'success');
                limparFormulario();
                carregarPessoas();
                break;

            case 'excluir':
                const respCliDel = await fetch(caminhoCliente);
                if (respCliDel.status === 200) {
                    await fetch(caminhoCliente, { method: 'DELETE' });
                }

                const respFuncDel = await fetch(caminhoFunc);
                const dataFuncDel = await respFuncDel.json().catch(() => ({}));
                if (respFuncDel.status === 200 && dataFuncDel.sucesso) {
                    await fetch(caminhoFunc, { method: 'DELETE' });
                }

                const respDelPessoa = await fetch(`${API_BASE_URL}/pessoa/${currentPersonId}`, { method: 'DELETE' });
                const dataDelPessoa = await respDelPessoa.json();

                if (!dataDelPessoa.sucesso) {
                    throw new Error('Erro ao excluir pessoa: ' + (dataDelPessoa.mensagem || respDelPessoa.status));
                }

                mostrarMensagem('Pessoa excluída com sucesso!', 'success');
                limparFormulario();
                carregarPessoas();
                break;
        }
    } catch (error) {
        console.error('Erro salvarOperacao:', error);
        mostrarMensagem(error.message || 'Erro ao processar operação', 'error');
    } finally {
        mostrarBotoes(true, false, false, false, false, false);
        bloquearCampos(false);
        document.getElementById('searchId').focus();
    }
}

function cancelarOperacao() {
    limparFormulario();
    mostrarBotoes(true, false, false, false, false, false);
    bloquearCampos(false);
    document.getElementById('searchId').disabled = false;
    document.getElementById('searchId').focus();
    mostrarMensagem('Operação cancelada', 'info');
}

async function carregarPessoas() {
    try {
        const response = await fetch(`${API_BASE_URL}/pessoa`);
        const data = await response.json();

        if (response.ok && data.sucesso) {
            renderizarTabelaPessoas(data.pessoas);
        } else {
            throw new Error(data.mensagem || 'Erro ao carregar pessoas');
        }
    } catch (error) {
        console.error('Erro:', error);
        mostrarMensagem('Erro ao carregar lista de pessoas', 'error');
    }
}

function renderizarTabelaPessoas(pessoas) {
    pessoasTableBody.innerHTML = '';

    pessoas.forEach(pessoa => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>
                <button class="btn-id" onclick='selecionarPessoa(${JSON.stringify(String(pessoa.cpf_pessoa))})'>
                    ${pessoa.cpf_pessoa}
                </button>
            </td>
            <td>${escapeHtml(pessoa.nome_pessoa)}</td>
            <td>${formatarData(pessoa.data_nascimento_pessoa)}</td>
            <td>${(pessoa.enderecos || []).map(e => escapeHtml(e.texto)).join('<br>') || '-'}</td>
            <td>${escapeHtml(mascararTelefone(pessoa.telefone_pessoa) || '-')}</td>
            <td>${pessoa.senha_pendente ? 'Pendente (1º acesso)' : 'Definida'}</td>
            <td>${escapeHtml(pessoa.email_pessoa)}</td>
        `;
        pessoasTableBody.appendChild(row);
    });
}

async function selecionarPessoa(id) {
    searchId.value = id;
    await buscarPessoa();
}

// Busca os cargos no backend e preenche o select
async function popularCargosSelect() {
    const selectCargo = document.getElementById('cargo_id_cargo');
    selectCargo.innerHTML = '<option value="">Cargo</option>';

    try {
        const response = await fetch(`${API_BASE_URL}/cargo/listar`);
        const data = await response.json();

        if (data.sucesso && Array.isArray(data.cargos)) {
            data.cargos.forEach(cargo => {
                const option = document.createElement('option');
                option.value = cargo.id_cargo;
                option.textContent = cargo.nome_cargo;
                selectCargo.appendChild(option);
            });
        } else {
            console.error('Erro ao listar cargos:', data.mensagem);
        }
    } catch (error) {
        console.error('Falha ao popular o menu de cargos:', error);
        const optionErro = document.createElement('option');
        optionErro.textContent = 'Erro ao carregar cargos';
        optionErro.disabled = true;
        selectCargo.appendChild(optionErro);
    }
}
