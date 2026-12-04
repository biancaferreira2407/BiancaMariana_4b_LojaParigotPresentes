const { pool, query } = require('../database');
const { consultarCep } = require('../utils/cep');
const { validarEndereco, inserirEndereco, enderecoParaTexto, MAX_ENDERECOS_POR_PESSOA } = require('../utils/endereco');
const { calcularFrete, garantirEstrutura: garantirTabelaFrete } = require('../utils/frete');
const erroNegocio = require('../utils/erroNegocio');

// Cria a tabela de endereços (e a de frete por cidade) e migra os endereços antigos que estavam em pessoa.
exports.garantirEstrutura = async () => {
    await query(`CREATE TABLE IF NOT EXISTS public.endereco (
        id_endereco SERIAL PRIMARY KEY,
        pessoa_cpf_pessoa VARCHAR(20) NOT NULL REFERENCES public.pessoa(cpf_pessoa) ON DELETE CASCADE,
        cep CHAR(8) NOT NULL CHECK (cep ~ '^[0-9]{8}$'),
        rua VARCHAR(120) NOT NULL,
        numero VARCHAR(10) NOT NULL,
        complemento VARCHAR(60),
        bairro VARCHAR(80) NOT NULL,
        cidade VARCHAR(80) NOT NULL,
        estado CHAR(2) NOT NULL,
        codigo_ibge VARCHAR(7),
        criado_em TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await query('CREATE INDEX IF NOT EXISTS idx_endereco_pessoa ON public.endereco (pessoa_cpf_pessoa)');
    await garantirTabelaFrete();

    // Migração única: só roda se as colunas antigas ainda existirem e a tabela nova estiver vazia.
    const colunas = await query(
        `SELECT column_name FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'pessoa' AND column_name IN ('cep_pessoa', 'endereco_pessoa')`
    );
    const nomes = colunas.rows.map(c => c.column_name);
    if (nomes.length !== 2) return;
    const jaTem = await query('SELECT 1 FROM public.endereco LIMIT 1');
    if (jaTem.rowCount) return;

    // Antes só existiam endereços de Campo Mourão - PR (o CEP era validado). Formato antigo do texto:
    // "Rua X, 123 - Bairro, Campo Mourão/PR". Se não casar com o formato, o texto inteiro vai para a rua.
    const antigos = await query(`SELECT cpf_pessoa, cep_pessoa, endereco_pessoa FROM public.pessoa WHERE cep_pessoa ~ '^[0-9]{8}$'`);
    for (const p of antigos.rows) {
        const m = String(p.endereco_pessoa || '').match(/^(.*?),\s*([^,\s-]+)\s*-\s*(.*?),\s*(.+)\/([A-Za-z]{2})$/);
        await query(
            `INSERT INTO public.endereco (pessoa_cpf_pessoa, cep, rua, numero, bairro, cidade, estado, codigo_ibge)
             VALUES ($1, $2, $3, $4, $5, 'Campo Mourão', 'PR', '4104303')`,
            [p.cpf_pessoa, p.cep_pessoa,
             (m ? m[1] : String(p.endereco_pessoa || 'Endereço antigo')).slice(0, 120),
             (m ? m[2] : 'S/N').slice(0, 10),
             ((m ? m[3] : '') || 'Não informado').slice(0, 80)]
        );
    }
    if (antigos.rowCount) console.log(`📍 ${antigos.rowCount} endereço(s) antigo(s) migrado(s) para a tabela endereco.`);
};

function enviarErro(res, erro, contexto) {
    if (erro.negocio) return res.status(400).json({ sucesso: false, mensagem: erro.message });
    console.error(`Erro em endereço (${contexto}):`, erro);
    return res.status(500).json({ sucesso: false, mensagem: 'Erro interno ao processar o endereço.' });
}

// ---------- consulta de CEP (pública: usada também na tela de cadastro, antes do login) ----------
exports.buscarCep = async (req, res) => {
    try {
        return res.json({ sucesso: true, endereco: await consultarCep(req.params.cep) });
    } catch (erro) {
        return res.status(/não encontrado|válido/i.test(erro.message) ? 404 : 502).json({ sucesso: false, mensagem: erro.message });
    }
};

// ---------- operações sobre os endereços de UMA pessoa (cliente logado ou admin escolhendo o CPF) ----------
const cpfDoCliente = req => req.usuario.cpf;
const cpfDoAdmin = req => String(req.params.cpf || '').trim();

const comAcao = (obterCpf, acao) => async (req, res) => {
    try { return await acao(obterCpf(req), req, res); }
    catch (erro) { return enviarErro(res, erro, acao.name); }
};

const listar = async (cpf, req, res) => {
    const r = await query('SELECT * FROM public.endereco WHERE pessoa_cpf_pessoa = $1 ORDER BY id_endereco', [cpf]);
    return res.json({ sucesso: true, enderecos: r.rows.map(e => ({ ...e, texto: enderecoParaTexto(e) })) });
};

const criar = async (cpf, req, res) => {
    const pessoa = await query('SELECT 1 FROM public.pessoa WHERE cpf_pessoa = $1', [cpf]);
    if (!pessoa.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Pessoa não encontrada.' });
    const total = await query('SELECT COUNT(*)::int AS n FROM public.endereco WHERE pessoa_cpf_pessoa = $1', [cpf]);
    if (total.rows[0].n >= MAX_ENDERECOS_POR_PESSOA) throw erroNegocio(`Limite de ${MAX_ENDERECOS_POR_PESSOA} endereços por pessoa atingido.`);
    const e = await inserirEndereco(pool, cpf, await validarEndereco(req.body));
    return res.status(201).json({ sucesso: true, mensagem: 'Endereço cadastrado.', endereco: { ...e, texto: enderecoParaTexto(e) } });
};

const atualizar = async (cpf, req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw erroNegocio('Endereço inválido.');
    const d = await validarEndereco(req.body);
    const r = await query(
        `UPDATE public.endereco SET cep=$3, rua=$4, numero=$5, complemento=$6, bairro=$7, cidade=$8, estado=$9, codigo_ibge=$10
          WHERE id_endereco = $1 AND pessoa_cpf_pessoa = $2 RETURNING *`,
        [id, cpf, d.cep, d.rua, d.numero, d.complemento, d.bairro, d.cidade, d.estado, d.codigo_ibge]
    );
    if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Endereço não encontrado.' });
    return res.json({ sucesso: true, mensagem: 'Endereço atualizado.', endereco: { ...r.rows[0], texto: enderecoParaTexto(r.rows[0]) } });
};

// Pedidos antigos guardam o texto do endereço, então excluir é seguro.
const excluir = async (cpf, req, res) => {
    const r = await query('DELETE FROM public.endereco WHERE id_endereco = $1 AND pessoa_cpf_pessoa = $2', [Number(req.params.id), cpf]);
    if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Endereço não encontrado.' });
    return res.json({ sucesso: true, mensagem: 'Endereço excluído.' });
};

const frete = async (cpf, req, res) => {
    const r = await query('SELECT * FROM public.endereco WHERE id_endereco = $1 AND pessoa_cpf_pessoa = $2', [Number(req.params.id), cpf]);
    if (!r.rowCount) return res.status(404).json({ sucesso: false, mensagem: 'Endereço não encontrado.' });
    const f = await calcularFrete(r.rows[0]);
    return res.json({ sucesso: true, taxa_entrega: f.taxa_centavos / 100, tipo: f.tipo, distancia_km: f.distancia_km, descricao: f.descricao });
};

exports.cliente = {
    listar: comAcao(cpfDoCliente, listar), criar: comAcao(cpfDoCliente, criar),
    atualizar: comAcao(cpfDoCliente, atualizar), excluir: comAcao(cpfDoCliente, excluir), frete: comAcao(cpfDoCliente, frete)
};
exports.admin = {
    listar: comAcao(cpfDoAdmin, listar), criar: comAcao(cpfDoAdmin, criar),
    atualizar: comAcao(cpfDoAdmin, atualizar), excluir: comAcao(cpfDoAdmin, excluir), frete: comAcao(cpfDoAdmin, frete)
};

// Admin: frete de um endereço ainda não cadastrado (pedido para outra pessoa). Recebe os mesmos campos do formulário.
exports.freteAvulso = async (req, res) => {
    try {
        const e = await validarEndereco(req.body);
        const f = await calcularFrete(e);
        return res.json({ sucesso: true, endereco: e, texto: enderecoParaTexto(e), taxa_entrega: f.taxa_centavos / 100, tipo: f.tipo, distancia_km: f.distancia_km, descricao: f.descricao });
    } catch (erro) { return enviarErro(res, erro, 'freteAvulso'); }
};
