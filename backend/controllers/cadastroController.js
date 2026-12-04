
const { pool } = require('../database');
const { normalizarTelefone, telefoneValido, MENSAGEM_TELEFONE } = require('../utils/telefone');
const { formatarNome, nomeValido, MENSAGEM_NOME } = require('../utils/nome');
const { validarEndereco, inserirEndereco } = require('../utils/endereco');
const { enviarCodigoCadastro } = require('../utils/email');
const crypto = require('crypto');

const MINUTOS_VALIDADE_CODIGO = 15;
const SEGUNDOS_ENTRE_ENVIOS = 60;
const MAX_TENTATIVAS_CODIGO = 5;

const gerarHash = valor => crypto.createHash('sha256').update(String(valor)).digest('hex');
const hashConfere = (valor, hashSalvo) => crypto.timingSafeEqual(Buffer.from(gerarHash(valor), 'hex'), Buffer.from(String(hashSalvo), 'hex'));
const gerarCodigo = () => String(crypto.randomInt(100000, 1000000));

// Cadastros ficam aqui até o cliente confirmar o e-mail; só então viram pessoa + cliente.
exports.garantirTabela = async () => {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS public.cadastro_pendente (
            email VARCHAR(75) PRIMARY KEY,
            cpf VARCHAR(20) NOT NULL,
            dados JSONB NOT NULL,
            codigo_hash VARCHAR(64) NOT NULL,
            expira_em TIMESTAMP WITHOUT TIME ZONE NOT NULL,
            tentativas INTEGER NOT NULL DEFAULT 0,
            ultimo_envio TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
            criado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await pool.query("DELETE FROM public.cadastro_pendente WHERE expira_em < NOW() - INTERVAL '1 day'");
};

// Validar os dígitos do CPF
function validarCPF(cpf) {
    cpf = String(cpf).replace(/\D/g, '');

    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
        return false;
    }

    let soma = 0;

    for (let i = 0; i < 9; i++) {
        soma += Number(cpf[i]) * (10 - i);
    }

    let digito = (soma * 10) % 11;
    if (digito === 10) digito = 0;

    if (digito !== Number(cpf[9])) return false;

    soma = 0;

    for (let i = 0; i < 10; i++) {
        soma += Number(cpf[i]) * (11 - i);
    }

    digito = (soma * 10) % 11;
    if (digito === 10) digito = 0;

    return digito === Number(cpf[10]);
}

// Cadastrar pessoa e cliente
exports.cadastrarCliente = async (req, res) => {
    const conexao = await pool.connect();

    try {
        const {
            cpf_pessoa,
            nome_pessoa,
            data_nascimento_pessoa,
            endereco,
            telefone_pessoa,
            email_pessoa,
            senha_pessoa
        } = req.body;

        const cpf = String(cpf_pessoa || '').replace(/\D/g, '');
        const nome = formatarNome(nome_pessoa);
        const telefone = normalizarTelefone(telefone_pessoa);
        const email = String(email_pessoa || '').trim().toLowerCase();
        const senha = String(senha_pessoa || '');

        if (
            !cpf || !nome || !data_nascimento_pessoa ||
            !endereco || !telefone || !email || !senha
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Preencha todos os campos.'
            });
        }

        // Endereço de qualquer cidade do Brasil: CEP, rua, número, bairro, cidade e estado (preenchidos pelo CEP).
        let enderecoValidado;
        try {
            enderecoValidado = await validarEndereco(endereco);
        } catch (erroEndereco) {
            if (!erroEndereco.negocio) throw erroEndereco;
            return res.status(400).json({ sucesso: false, mensagem: erroEndereco.message });
        }

        if (!nomeValido(nome)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: MENSAGEM_NOME
            });
        }

        if (!validarCPF(cpf)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'CPF inválido.'
            });
        }

        if (!telefoneValido(telefone)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: MENSAGEM_TELEFONE
            });
        }

        if (nome.length > 60 || email.length > 75) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Um ou mais campos ultrapassaram o limite permitido.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Informe um e-mail válido.'
            });
        }

        if (senha.length < 6 || senha.length > 50) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'A senha deve ter entre 6 e 50 caracteres.'
            });
        }


        const partesData = String(data_nascimento_pessoa).split('-').map(Number);
        const [ano, mes, dia] = partesData;

        const dataValida =
            /^\d{4}-\d{2}-\d{2}$/.test(data_nascimento_pessoa) &&
            new Date(Date.UTC(ano, mes - 1, dia)).getUTCFullYear() === ano &&
            new Date(Date.UTC(ano, mes - 1, dia)).getUTCMonth() === mes - 1 &&
            new Date(Date.UTC(ano, mes - 1, dia)).getUTCDate() === dia;

        const hoje = new Date();
        const hojeFormatado = [
            hoje.getFullYear(),
            String(hoje.getMonth() + 1).padStart(2, '0'),
            String(hoje.getDate()).padStart(2, '0')
        ].join('-');

        if (!dataValida || data_nascimento_pessoa > hojeFormatado) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Data de nascimento inválida.'
            });
        }


        // CPF e e-mail não podem pertencer a uma conta que já existe.
        const cpfExistente = await conexao.query('SELECT 1 FROM pessoa WHERE cpf_pessoa = $1', [cpf]);
        if (cpfExistente.rows.length > 0) {
            return res.status(409).json({ sucesso: false, mensagem: 'Este CPF já está cadastrado.' });
        }
        const emailExistente = await conexao.query('SELECT 1 FROM pessoa WHERE LOWER(email_pessoa) = $1', [email]);
        if (emailExistente.rows.length > 0) {
            return res.status(409).json({ sucesso: false, mensagem: 'Este e-mail já está cadastrado.' });
        }

        // Evita disparar e-mails em sequência para o mesmo endereço.
        const recente = await conexao.query(
            `SELECT CEIL(EXTRACT(EPOCH FROM (ultimo_envio + INTERVAL '${SEGUNDOS_ENTRE_ENVIOS} seconds' - NOW())))::int AS espera
               FROM public.cadastro_pendente WHERE email = $1`, [email]);
        if (recente.rowCount && recente.rows[0].espera > 0) {
            return res.status(429).json({ sucesso: false, mensagem: `Já enviamos um código para este e-mail. Aguarde ${recente.rows[0].espera} segundos para tentar de novo.` });
        }

        // Guarda o cadastro como pendente (substitui um pendente anterior do mesmo e-mail/CPF) e envia o código.
        const codigo = gerarCodigo();
        const dados = { cpf, nome, data_nascimento_pessoa, endereco: enderecoValidado, telefone, senha };
        await conexao.query('DELETE FROM public.cadastro_pendente WHERE email = $1 OR cpf = $2', [email, cpf]);
        await conexao.query(
            `INSERT INTO public.cadastro_pendente (email, cpf, dados, codigo_hash, expira_em)
             VALUES ($1, $2, $3, $4, NOW() + INTERVAL '${MINUTOS_VALIDADE_CODIGO} minutes')`,
            [email, cpf, JSON.stringify(dados), gerarHash(codigo)]
        );

        try {
            await enviarCodigoCadastro(email, nome, codigo, MINUTOS_VALIDADE_CODIGO);
        } catch (erroEmail) {
            console.error('Erro ao enviar o código de confirmação do cadastro:', erroEmail.message);
            await conexao.query('DELETE FROM public.cadastro_pendente WHERE email = $1', [email]);
            return res.status(502).json({ sucesso: false, mensagem: 'Não foi possível enviar o e-mail de confirmação. Confira o endereço e tente novamente em instantes.' });
        }

        return res.status(202).json({
            sucesso: true,
            precisa_confirmar: true,
            email,
            minutos_validade: MINUTOS_VALIDADE_CODIGO,
            mensagem: 'Enviamos um código de confirmação para o seu e-mail.'
        });

    } catch (error) {
        await conexao.query('ROLLBACK').catch(() => {});

        console.error('Erro ao cadastrar cliente:', error);

        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro interno ao realizar o cadastro.'
        });

    } finally {
        conexao.release();
    }
};

// Reenvia um novo código para um cadastro que ainda está pendente.
exports.reenviarCodigo = async (req, res) => {
    try {
        const email = String(req.body.email_pessoa || '').trim().toLowerCase();
        const pendente = await pool.query(
            `SELECT dados, CEIL(EXTRACT(EPOCH FROM (ultimo_envio + INTERVAL '${SEGUNDOS_ENTRE_ENVIOS} seconds' - NOW())))::int AS espera
               FROM public.cadastro_pendente WHERE email = $1`, [email]);
        if (!pendente.rowCount) {
            return res.status(404).json({ sucesso: false, mensagem: 'Não encontramos um cadastro aguardando confirmação para este e-mail. Faça o cadastro novamente.' });
        }
        if (pendente.rows[0].espera > 0) {
            return res.status(429).json({ sucesso: false, mensagem: `Aguarde ${pendente.rows[0].espera} segundos para pedir um novo código.` });
        }

        const codigo = gerarCodigo();
        await pool.query(
            `UPDATE public.cadastro_pendente
                SET codigo_hash = $2, tentativas = 0, ultimo_envio = NOW(), expira_em = NOW() + INTERVAL '${MINUTOS_VALIDADE_CODIGO} minutes'
              WHERE email = $1`, [email, gerarHash(codigo)]);
        try {
            await enviarCodigoCadastro(email, pendente.rows[0].dados.nome, codigo, MINUTOS_VALIDADE_CODIGO);
        } catch (erroEmail) {
            console.error('Erro ao reenviar o código de confirmação:', erroEmail.message);
            return res.status(502).json({ sucesso: false, mensagem: 'Não foi possível enviar o e-mail. Tente novamente em instantes.' });
        }
        return res.json({ sucesso: true, mensagem: 'Enviamos um novo código para o seu e-mail.' });
    } catch (error) {
        console.error('Erro ao reenviar código de cadastro:', error);
        return res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao reenviar o código.' });
    }
};

// Confere o código e, se estiver certo, cria a conta (pessoa + cliente) de verdade.
exports.confirmarCadastro = async (req, res) => {
    const email = String(req.body.email_pessoa || '').trim().toLowerCase();
    const codigo = String(req.body.codigo || '').replace(/\D/g, '');
    if (!email || codigo.length !== 6) {
        return res.status(400).json({ sucesso: false, mensagem: 'Digite o código de 6 dígitos enviado para o seu e-mail.' });
    }

    const conexao = await pool.connect();
    try {
        await conexao.query('BEGIN');
        const r = await conexao.query('SELECT dados, codigo_hash, tentativas, (expira_em < NOW()) AS expirado FROM public.cadastro_pendente WHERE email = $1 FOR UPDATE', [email]);
        if (!r.rowCount) {
            await conexao.query('ROLLBACK');
            return res.status(404).json({ sucesso: false, mensagem: 'Não encontramos um cadastro aguardando confirmação para este e-mail. Faça o cadastro novamente.' });
        }
        const pendente = r.rows[0];
        if (pendente.expirado) {
            await conexao.query('ROLLBACK');
            return res.status(410).json({ sucesso: false, mensagem: 'O código expirou. Peça um novo código.' });
        }
        if (pendente.tentativas >= MAX_TENTATIVAS_CODIGO) {
            await conexao.query('ROLLBACK');
            return res.status(429).json({ sucesso: false, mensagem: 'Muitas tentativas erradas. Peça um novo código.' });
        }
        if (!hashConfere(codigo, pendente.codigo_hash)) {
            await conexao.query('UPDATE public.cadastro_pendente SET tentativas = tentativas + 1 WHERE email = $1', [email]);
            await conexao.query('COMMIT');
            const restantes = MAX_TENTATIVAS_CODIGO - (pendente.tentativas + 1);
            return res.status(400).json({ sucesso: false, mensagem: restantes > 0 ? `Código incorreto. Você ainda tem ${restantes} tentativa(s).` : 'Código incorreto. Peça um novo código.' });
        }

        const d = pendente.dados;
        // Entre o cadastro e a confirmação alguém pode ter criado conta com o mesmo CPF/e-mail.
        const duplicado = await conexao.query('SELECT 1 FROM pessoa WHERE cpf_pessoa = $1 OR LOWER(email_pessoa) = $2', [d.cpf, email]);
        if (duplicado.rowCount) {
            await conexao.query('DELETE FROM public.cadastro_pendente WHERE email = $1', [email]);
            await conexao.query('COMMIT');
            return res.status(409).json({ sucesso: false, mensagem: 'Este CPF ou e-mail já foi cadastrado. Tente entrar na sua conta.' });
        }

        await conexao.query(
            `INSERT INTO pessoa (cpf_pessoa, nome_pessoa, data_nascimento_pessoa, telefone_pessoa, senha_pessoa, email_pessoa)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [d.cpf, d.nome, d.data_nascimento_pessoa, d.telefone, d.senha, email]
        );
        // Primeiro endereço de entrega da pessoa (cadastros pendentes antigos, sem endereço estruturado, ficam sem).
        if (d.endereco && typeof d.endereco === 'object') await inserirEndereco(conexao, d.cpf, d.endereco);
        await conexao.query(
            'INSERT INTO cliente (pessoa_cpf_pessoa, renda_cliente, data_cadastro_cliente) VALUES ($1, NULL, CURRENT_DATE)',
            [d.cpf]
        );
        await conexao.query('DELETE FROM public.cadastro_pendente WHERE email = $1', [email]);
        await conexao.query('COMMIT');

        return res.status(201).json({ sucesso: true, mensagem: 'E-mail confirmado! Cadastro realizado com sucesso.' });
    } catch (error) {
        await conexao.query('ROLLBACK').catch(() => {});
        console.error('Erro ao confirmar cadastro:', error);
        return res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao confirmar o cadastro.' });
    } finally {
        conexao.release();
    }
};
