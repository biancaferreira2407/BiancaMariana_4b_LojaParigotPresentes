
const formLogin = document.getElementById('formLogin');
const mensagemLogin = document.getElementById('mensagemLogin');
const campoSenha = document.getElementById('senha');
const alternarSenha = document.getElementById('alternarSenha');

const modalPerfil = document.getElementById('modalPerfil');
const btnCliente = document.getElementById('btnCliente');
const btnAdmin = document.getElementById('btnAdmin');

// Vindo do cadastro: avisa que a conta foi criada e já preenche o e-mail.
const emailContaCriada = sessionStorage.getItem('contaCriada');
if (emailContaCriada) {
    sessionStorage.removeItem('contaCriada');
    document.getElementById('usuario').value = emailContaCriada;
    mensagemLogin.textContent = 'Conta criada com sucesso! Faça login para continuar.';
    mensagemLogin.classList.add('sucesso');
    campoSenha.focus();
}

// Cookie de preferências: preenche o e-mail lembrado (só se a pessoa permitiu esse tipo de cookie).
const caixaLembrar = document.getElementById('lembrarEmail');
if (window.CookiesAviso && !emailContaCriada && CookiesAviso.permitido('preferencias')) {
    const emailLembrado = CookiesAviso.ler('email_lembrado');
    if (emailLembrado) {
        document.getElementById('usuario').value = emailLembrado;
        caixaLembrar.checked = true;
        campoSenha.focus();
    }
}

// Lê a resposta do servidor. Se vier algo que não é JSON (erro 500 do Express, página de erro),
// mostra uma mensagem útil em vez de dizer que o servidor está desligado.
async function lerResposta(resposta) {
    try {
        return await resposta.json();
    } catch (erro) {
        return { sucesso: false, mensagem: `O servidor respondeu com um erro inesperado (HTTP ${resposta.status}). Veja o terminal do backend para o motivo.` };
    }
}

let usuarioLogin = '';
let senhaLogin = '';

// Mostrar ou ocultar senha
alternarSenha.addEventListener('click', () => {
    const senhaVisivel = campoSenha.type === 'text';

    campoSenha.type = senhaVisivel ? 'password' : 'text';

    alternarSenha.innerHTML = senhaVisivel
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="21" height="21"
             viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
             <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/>
             <circle cx="12" cy="12" r="3"/>
           </svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="21" height="21"
             viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
             <path d="M3 3l18 18"/>
             <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8"/>
             <path d="M9.9 5.2A11 11 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8"/>
             <path d="M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7a10 10 0 0 0 3-.5"/>
           </svg>`;

    alternarSenha.setAttribute(
        'aria-label',
        senhaVisivel ? 'Mostrar senha' : 'Ocultar senha'
    );
});

// Primeira validação do login
formLogin.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const usuario = document.getElementById('usuario').value.trim();
    const senha = campoSenha.value;

    if (!usuario || !senha) {
        mensagemLogin.textContent = 'Preencha o e-mail e a senha.';
        return;
    }

    try {
        mensagemLogin.textContent = 'Validando login...';

        const resposta = await fetch('http://localhost:3001/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email_pessoa: usuario,
                senha_pessoa: senha
            })
        });

        const dados = await lerResposta(resposta);

        // Cadastro feito pelo admin, sem senha: segue para criar a senha com código por e-mail.
        if (dados.primeiroAcesso) {
            window.location.href = `../esqueciSenha/esqueciSenha.html?primeiroAcesso=1&email=${encodeURIComponent(usuario)}`;
            return;
        }

        if (!resposta.ok) {
            mensagemLogin.textContent = dados.mensagem;
            return;
        }

        // Se possuir os dois perfis, abre a janela.
        if (dados.escolherPerfil) {
            usuarioLogin = usuario;
            senhaLogin = senha;

            mensagemLogin.textContent = '';
            modalPerfil.hidden = false;
            return;
        }

        // Se possuir apenas um perfil, finaliza o login.
        finalizarLogin(dados);

    } catch (erro) {
        console.error('Erro no login:', erro);
        mensagemLogin.textContent = 'Não foi possível conectar ao servidor.';
    }
});

// Escolher entre cliente e administrador
async function escolherPerfil(perfil) {
    try {
        btnCliente.disabled = true;
        btnAdmin.disabled = true;

        const resposta = await fetch('http://localhost:3001/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email_pessoa: usuarioLogin,
                senha_pessoa: senhaLogin,
                perfil: perfil
            })
        });

        const dados = await lerResposta(resposta);

        if (!resposta.ok) {
            mensagemLogin.textContent = dados.mensagem;
            btnCliente.disabled = false;
            btnAdmin.disabled = false;
            return;
        }

        finalizarLogin(dados);

    } catch (erro) {
        console.error('Erro ao escolher perfil:', erro);
        mensagemLogin.textContent = 'Erro ao conectar ao servidor.';

        btnCliente.disabled = false;
        btnAdmin.disabled = false;
    }
}

// Armazenar dados e redirecionar
function finalizarLogin(dados) {
    // Marcar "Lembrar meu e-mail" é a autorização para o cookie de preferências (dura 30 dias).
    if (window.CookiesAviso && caixaLembrar) {
        if (caixaLembrar.checked) {
            CookiesAviso.permitir('preferencias');
            CookiesAviso.gravar('email_lembrado', (dados.cliente && dados.cliente.email_pessoa) || usuarioLogin, 30);
        } else {
            CookiesAviso.apagar('email_lembrado');
        }
    }

    sessionStorage.setItem('token', dados.token);
    sessionStorage.setItem('cliente', JSON.stringify(dados.cliente));
    sessionStorage.setItem('perfil', dados.perfil);

    // Funcionário: módulos liberados para o cargo dele (o menu e as telas admin usam para limitar o acesso).
    if (dados.perfil === 'admin') {
        sessionStorage.setItem('permissoes', JSON.stringify(dados.permissoes || []));
    } else {
        sessionStorage.removeItem('permissoes');
    }

    if (dados.perfil === 'admin') {
        sessionStorage.removeItem('redirecionarAposLogin');
        window.location.href = '../../admin/menu/menu.html';
    } else {
        const destino = sessionStorage.getItem('redirecionarAposLogin');
        sessionStorage.removeItem('redirecionarAposLogin');

        // Só aceita destinos relativos do próprio frontend.
        if (destino && destino.startsWith('../') && !destino.startsWith('//')) {
            window.location.href = destino;
        } else {
            window.location.href = '../dashboard/dashboard.html';
        }
    }
}

// Eventos dos botões
btnCliente.addEventListener('click', () => {
    escolherPerfil('cliente');
});

btnAdmin.addEventListener('click', () => {
    escolherPerfil('admin');
});
