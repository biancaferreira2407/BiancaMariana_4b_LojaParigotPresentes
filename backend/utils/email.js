const nodemailer = require('nodemailer');

// Conta do Gmail que envia os e-mails da loja (veja .env.example).
// Modo de teste (EMAIL_MODO_TESTE=1 no .env): não envia nada; o código aparece no terminal do servidor.
// Serve para desenvolver/testar sem depender do Gmail.
const modoTeste = () => ['1', 'true', 'sim'].includes(String(process.env.EMAIL_MODO_TESTE || '').trim().toLowerCase());

let transporter = null;
function obterTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: (process.env.EMAIL_APP_PASSWORD || '').replace(/\s/g, '')
            }
        });
    }
    return transporter;
}

function traduzirErroEmail(erro) {
    if (erro && (erro.code === 'EAUTH' || erro.responseCode === 535)) {
        return 'O Gmail recusou o login (EMAIL_USER / EMAIL_APP_PASSWORD no .env). Gere uma nova "senha de app" na conta Google.';
    }
    if (erro && ['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ENOTFOUND'].includes(erro.code)) {
        return 'Sem conexão com o servidor de e-mail do Gmail (internet/firewall).';
    }
    return (erro && erro.message) || 'falha desconhecida';
}

// Envia um e-mail. "codigo" é só para o modo de teste mostrar no terminal.
async function enviarEmail(opcoes, codigo) {
    if (modoTeste()) {
        console.log(`\n📧 [EMAIL_MODO_TESTE] Para: ${opcoes.to} | Assunto: ${opcoes.subject}`);
        if (codigo) console.log(`   🔑 Código: ${codigo}\n`);
        return;
    }
    if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
        throw new Error('As configurações do Gmail (EMAIL_USER / EMAIL_APP_PASSWORD) não foram preenchidas no .env.');
    }
    try {
        await obterTransporter().sendMail({ from: `"Parigot Presentes" <${process.env.EMAIL_USER}>`, ...opcoes });
    } catch (erro) {
        const motivo = traduzirErroEmail(erro);
        console.error(`❌ Falha ao enviar e-mail para ${opcoes.to}: ${motivo}`);
        const novo = new Error(motivo);
        novo.original = erro;
        throw novo;
    }
}

// Usado na inicialização para avisar cedo se o Gmail não está funcionando.
async function verificarEmail() {
    if (modoTeste()) return { ok: true, modoTeste: true };
    if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
        return { ok: false, motivo: 'EMAIL_USER / EMAIL_APP_PASSWORD não preenchidos no .env.' };
    }
    try {
        await Promise.race([
            obterTransporter().verify(),
            new Promise((_, rejeitar) => setTimeout(() => rejeitar(Object.assign(new Error('tempo esgotado'), { code: 'ETIMEDOUT' })), 10000))
        ]);
        return { ok: true };
    } catch (erro) {
        return { ok: false, motivo: traduzirErroEmail(erro) };
    }
}

const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// E-mail com o código para confirmar o cadastro de um novo cliente.
async function enviarCodigoCadastro(email, nome, codigo, minutosValidade) {
    await enviarEmail({
        to: email,
        subject: 'Confirme o seu cadastro na Parigot Presentes',
        html: `
            <div style="font-family: Arial, sans-serif; color: #4D3328;">
                <h2 style="color: #CC6060;">Parigot Presentes</h2>
                <p>Olá, ${escapar(String(nome || '').split(' ')[0])}! Falta pouco para concluir o seu cadastro.</p>
                <p>Digite o código abaixo na página de cadastro para confirmar o seu e-mail:</p>
                <h1 style="color: #CC6060; letter-spacing: 8px; text-align: center;">${escapar(codigo)}</h1>
                <p>Esse código é válido por ${Number(minutosValidade)} minutos.</p>
                <p>Se você não pediu este cadastro, ignore este e-mail: nada será criado.</p>
            </div>
        `
    }, codigo);
}

module.exports = { enviarCodigoCadastro, enviarEmail, verificarEmail, modoTeste };
