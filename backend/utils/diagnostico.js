// Verificação feita ao iniciar o servidor: mostra no terminal, em português, o que impediria
// o login e o cadastro de funcionar (banco desatualizado, Gmail recusando, Node antigo...).
const { query } = require('../database');
const { verificarEmail, modoTeste } = require('./email');

const TABELAS = ['pessoa', 'cliente', 'funcionario', 'cargo', 'cargo_has_tabela', 'tabelas_card_menu', 'endereco', 'cadastro_pendente', 'recuperacao_senha'];
const COLUNAS_PESSOA = ['cpf_pessoa', 'nome_pessoa', 'data_nascimento_pessoa', 'telefone_pessoa', 'senha_pessoa', 'email_pessoa'];

exports.executar = async () => {
    const problemas = [];

    const versaoNode = Number(process.versions.node.split('.')[0]);
    if (versaoNode < 18) problemas.push(`Node.js ${process.versions.node} é antigo demais: o CEP e o cadastro precisam do Node 18 ou mais novo.`);

    if (!process.env.JWT_SECRET) problemas.push('JWT_SECRET não está definido no backend/.env: o login não consegue gerar a sessão.');

    try {
        const tabelas = await query(
            `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`, [TABELAS]);
        const existentes = tabelas.rows.map(t => t.table_name);
        const faltando = TABELAS.filter(t => !existentes.includes(t));
        if (faltando.length) problemas.push(`Tabelas ausentes no banco "${process.env.DB_NAME}": ${faltando.join(', ')}. Rode documentacao/DW_proj_4bim.sql neste banco.`);

        const colunas = await query(
            `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pessoa' AND column_name = ANY($1)`, [COLUNAS_PESSOA]);
        const colunasFaltando = COLUNAS_PESSOA.filter(c => !colunas.rows.some(r => r.column_name === c));
        if (existentes.includes('pessoa') && colunasFaltando.length) problemas.push(`A tabela pessoa não tem as colunas: ${colunasFaltando.join(', ')}.`);

        if (existentes.includes('pessoa')) {
            const total = await query('SELECT COUNT(*)::int AS total FROM pessoa');
            if (total.rows[0].total === 0) problemas.push('A tabela pessoa está vazia: não há ninguém para fazer login (o cadastro de novos clientes continua funcionando).');
        }
    } catch (erro) {
        problemas.push(`Não foi possível conferir as tabelas do banco: ${erro.message}`);
    }

    const email = await verificarEmail();
    if (email.modoTeste) {
        console.log('📧 EMAIL_MODO_TESTE ligado: os códigos de confirmação aparecem aqui no terminal (nenhum e-mail é enviado).');
    } else if (!email.ok) {
        problemas.push(`E-mail (Gmail) não está funcionando: ${email.motivo} Sem ele o cadastro não envia o código de confirmação. Para testar sem Gmail, coloque EMAIL_MODO_TESTE=1 no backend/.env.`);
    }

    if (problemas.length) {
        console.error('\n⚠️  PROBLEMAS ENCONTRADOS (login/cadastro podem falhar):');
        problemas.forEach(p => console.error(`   • ${p}`));
        console.error('');
    } else {
        console.log('✅ Verificação do ambiente: banco, tabelas e e-mail OK.');
    }
};

exports.modoTeste = modoTeste;
