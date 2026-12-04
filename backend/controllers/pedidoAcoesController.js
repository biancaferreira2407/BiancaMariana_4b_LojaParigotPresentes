const { pool, query } = require('../database');
const { variarEstoque } = require('../utils/estoque');

// Regras de negócio (prazos em horas).
const PRAZO_CONFIRMAR_ENTREGA_H = 24;   // cliente confirma o recebimento depois que a loja marca "Entregue"
const PRAZO_ESTORNO_H = 24;             // loja faz o estorno depois que o cliente aceita o cancelamento

const norm = valor => String(valor ?? '').trim().toLowerCase();
const pagamentoConfirmado = status => ['confirmado', 'pago'].includes(norm(status));
const pedidoEntregue = status => ['entregue', 'concluido', 'concluído'].includes(norm(status));
const pedidoCancelado = status => norm(status) === 'cancelado';
const semCliente = cpf => !cpf || String(cpf) === '0';
const verdadeiro = valor => valor === true || valor === 'true' || valor === 1 || valor === '1';

// Cria as colunas necessárias na tabela pedido (bancos já em uso não precisam rodar script).
exports.garantirEstrutura = async () => {
    await query(`
        ALTER TABLE public.pedido
            ADD COLUMN IF NOT EXISTS entregue_em TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS confirmacao_entrega VARCHAR(20),
            ADD COLUMN IF NOT EXISTS confirmacao_entrega_em TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS cancelamento_status VARCHAR(30),
            ADD COLUMN IF NOT EXISTS cancelamento_origem VARCHAR(10),
            ADD COLUMN IF NOT EXISTS cancelamento_motivo VARCHAR(250),
            ADD COLUMN IF NOT EXISTS cancelamento_solicitado_em TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS cancelamento_resposta_em TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS estorno_status VARCHAR(30),
            ADD COLUMN IF NOT EXISTS estorno_prazo TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS estorno_realizado_em TIMESTAMP WITHOUT TIME ZONE,
            ADD COLUMN IF NOT EXISTS estorno_confirmado_em TIMESTAMP WITHOUT TIME ZONE
    `);
};

/* ---------- utilidades ---------- */

// Executa a ação dentro de uma transação. A função recebe o client e devolve
// { erro, status } para recusar ou { mensagem, ...extras } para concluir.
async function transacao(res, mensagemFalha, acao) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const resultado = await acao(client);
        if (resultado.erro) {
            await client.query('ROLLBACK');
            return res.status(resultado.status || 400).json({ sucesso: false, mensagem: resultado.erro });
        }
        await client.query('COMMIT');
        return res.json({ sucesso: true, ...resultado });
    } catch (erro) {
        await client.query('ROLLBACK').catch(() => {});
        console.error(`${mensagemFalha}:`, erro);
        return res.status(500).json({ sucesso: false, mensagem: `${mensagemFalha}. Tente novamente.` });
    } finally {
        client.release();
    }
}

function idDaRota(req) {
    const id = Number(req.params.id);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// Busca o pedido travando a linha (FOR UPDATE) para duas respostas simultâneas não se atropelarem.
async function buscarPedido(client, id) {
    const r = await client.query(`
        SELECT p.id_pedido, p.cliente_pessoa_cpf_pessoa AS cpf_cliente, p.status_pedido, p.entrega_ou_retirada,
               p.entregue_em, p.confirmacao_entrega, p.cancelamento_status, p.estorno_status,
               pg.status_pagamento, pg.valor_total_pagamento AS valor_total,
               (p.entregue_em IS NOT NULL AND p.entregue_em + INTERVAL '${PRAZO_CONFIRMAR_ENTREGA_H} hours' >= NOW()) AS dentro_prazo_entrega
        FROM public.pedido p
        LEFT JOIN public.pagamento pg ON pg.pedido_id_pedido = p.id_pedido
        WHERE p.id_pedido = $1
        FOR UPDATE OF p
    `, [id]);
    return r.rows[0] || null;
}

// Avisa a loja (aparece no sino das notificações do admin). Apaga e recria a linha para
// o aviso voltar a aparecer como novo mesmo que o mesmo tipo já tenha existido antes.
async function notificarAdmin(client, idPedido, tipo) {
    await client.query('DELETE FROM public.notificacao_admin WHERE pedido_id_pedido = $1 AND tipo = $2', [idPedido, tipo]);
    await client.query('INSERT INTO public.notificacao_admin (pedido_id_pedido, tipo) VALUES ($1, $2)', [idPedido, tipo]);
}

async function marcarAvisosComoLidos(client, idPedido, tipos) {
    await client.query(
        'UPDATE public.notificacao_admin SET lida = TRUE, lida_em = CURRENT_TIMESTAMP WHERE pedido_id_pedido = $1 AND tipo = ANY($2::text[]) AND lida = FALSE',
        [idPedido, tipos]
    );
}

// Devolve os itens do pedido ao estoque (nunca para pedido já entregue: a mercadoria saiu da loja;
// se ela voltar, o gerente registra a entrada na tela de Estoque).
async function devolverItensAoEstoque(client, pedido, motivo, cpf) {
    if (pedidoEntregue(pedido.status_pedido)) return false;
    const itens = await client.query(
        'SELECT produto_id_produto, quantidade FROM public.pedido_has_produto WHERE pedido_id_pedido = $1 ORDER BY produto_id_produto',
        [pedido.id_pedido]
    );
    for (const item of itens.rows) {
        await variarEstoque(client, item.produto_id_produto, Number(item.quantidade), {
            tipo: 'cancelamento', motivo, cpf, idPedido: pedido.id_pedido
        });
    }
    return true;
}

const pedidoDoCliente = (pedido, req) => pedido && String(pedido.cpf_cliente) === String(req.usuario.cpf);

/* ---------- CLIENTE: cancelar enquanto o pagamento não foi confirmado ---------- */

exports.cancelarPeloCliente = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });
    const motivo = String(req.body?.motivo || '').trim().slice(0, 250) || 'Cancelado pelo cliente antes da confirmação do pagamento';

    return transacao(res, 'Não foi possível cancelar o pedido', async client => {
        const p = await buscarPedido(client, id);
        if (!pedidoDoCliente(p, req)) return { erro: 'Pedido não encontrado.', status: 404 };
        if (pedidoCancelado(p.status_pedido)) return { erro: 'Este pedido já foi cancelado.', status: 409 };
        if (pagamentoConfirmado(p.status_pagamento)) {
            return { erro: 'A loja já confirmou o pagamento deste pedido, por isso ele não pode mais ser cancelado por aqui. Entre em contato com a loja.', status: 409 };
        }

        await devolverItensAoEstoque(client, p, `Pedido #${id} cancelado pelo cliente`, req.usuario.cpf);
        await client.query(`
            UPDATE public.pedido
               SET status_pedido = 'Cancelado', cancelamento_status = 'cancelado', cancelamento_origem = 'cliente',
                   cancelamento_motivo = $2, cancelamento_solicitado_em = NOW(), cancelamento_resposta_em = NOW()
             WHERE id_pedido = $1`, [id, motivo]);
        await marcarAvisosComoLidos(client, id, ['pagamento_a_verificar']);
        await notificarAdmin(client, id, 'pedido_cancelado_cliente');
        return { mensagem: `Pedido #${id} cancelado.` };
    });
};

/* ---------- LOJA: pedir o cancelamento (o cliente precisa aceitar) ---------- */

exports.solicitarCancelamentoLoja = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });
    const motivo = String(req.body?.motivo || '').trim();
    if (motivo.length < 3) return res.status(400).json({ sucesso: false, mensagem: 'Informe o motivo do cancelamento.' });
    if (motivo.length > 250) return res.status(400).json({ sucesso: false, mensagem: 'O motivo pode ter no máximo 250 caracteres.' });

    return transacao(res, 'Não foi possível solicitar o cancelamento', async client => {
        const p = await buscarPedido(client, id);
        if (!p) return { erro: 'Pedido não encontrado.', status: 404 };
        if (pedidoCancelado(p.status_pedido)) return { erro: 'Este pedido já está cancelado.', status: 409 };
        if (p.cancelamento_status === 'aguardando_cliente') return { erro: 'Já existe um cancelamento aguardando a resposta do cliente.', status: 409 };
        if (pedidoEntregue(p.status_pedido) && p.confirmacao_entrega !== 'nao_recebido') {
            return { erro: 'Este pedido já foi entregue. Para pedidos entregues use as devoluções.', status: 409 };
        }

        // Venda de balcão sem cliente cadastrado: não há ninguém para aceitar, cancela direto.
        if (semCliente(p.cpf_cliente)) {
            await devolverItensAoEstoque(client, p, `Pedido #${id} cancelado pela loja`, req.usuario.cpf);
            await client.query(`
                UPDATE public.pedido
                   SET status_pedido = 'Cancelado', cancelamento_status = 'cancelado', cancelamento_origem = 'loja',
                       cancelamento_motivo = $2, cancelamento_solicitado_em = NOW(), cancelamento_resposta_em = NOW()
                 WHERE id_pedido = $1`, [id, motivo]);
            return { mensagem: `Pedido #${id} cancelado (sem cliente cadastrado, não precisa de aceite).`, cancelado: true };
        }

        await client.query(`
            UPDATE public.pedido
               SET cancelamento_status = 'aguardando_cliente', cancelamento_origem = 'loja', cancelamento_motivo = $2,
                   cancelamento_solicitado_em = NOW(), cancelamento_resposta_em = NULL
             WHERE id_pedido = $1`, [id, motivo]);
        return { mensagem: `Solicitação enviada. O cliente será avisado no site e o pedido #${id} só é cancelado quando ele aceitar.` };
    });
};

exports.retirarCancelamentoLoja = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });

    return transacao(res, 'Não foi possível retirar a solicitação', async client => {
        const p = await buscarPedido(client, id);
        if (!p) return { erro: 'Pedido não encontrado.', status: 404 };
        if (p.cancelamento_status !== 'aguardando_cliente') return { erro: 'Não há cancelamento aguardando o cliente neste pedido.', status: 409 };
        await client.query(`
            UPDATE public.pedido
               SET cancelamento_status = NULL, cancelamento_origem = NULL, cancelamento_motivo = NULL,
                   cancelamento_solicitado_em = NULL, cancelamento_resposta_em = NULL
             WHERE id_pedido = $1`, [id]);
        return { mensagem: `Solicitação de cancelamento do pedido #${id} retirada.` };
    });
};

/* ---------- CLIENTE: aceitar ou recusar o cancelamento pedido pela loja ---------- */

exports.responderCancelamento = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });
    const aceitar = verdadeiro(req.body?.aceitar);

    return transacao(res, 'Não foi possível registrar a sua resposta', async client => {
        const p = await buscarPedido(client, id);
        if (!pedidoDoCliente(p, req)) return { erro: 'Pedido não encontrado.', status: 404 };
        if (p.cancelamento_status !== 'aguardando_cliente') return { erro: 'Não há cancelamento aguardando a sua resposta.', status: 409 };

        if (!aceitar) {
            await client.query(`UPDATE public.pedido SET cancelamento_status = 'recusado', cancelamento_resposta_em = NOW() WHERE id_pedido = $1`, [id]);
            await notificarAdmin(client, id, 'cancelamento_recusado');
            return { mensagem: `Você recusou o cancelamento. O pedido #${id} continua normalmente.` };
        }

        const pago = pagamentoConfirmado(p.status_pagamento);
        await devolverItensAoEstoque(client, p, `Pedido #${id} cancelado (aceito pelo cliente)`, req.usuario.cpf);
        await client.query(`
            UPDATE public.pedido
               SET status_pedido = 'Cancelado', cancelamento_status = 'cancelado', cancelamento_resposta_em = NOW(),
                   estorno_status = CASE WHEN $2::boolean THEN 'pendente' ELSE NULL END,
                   estorno_prazo = CASE WHEN $2::boolean THEN NOW() + INTERVAL '${PRAZO_ESTORNO_H} hours' ELSE NULL END
             WHERE id_pedido = $1`, [id, pago]);
        await notificarAdmin(client, id, pago ? 'estorno_pendente' : 'cancelamento_aceito');
        return {
            mensagem: pago
                ? `Cancelamento aceito. A loja tem até ${PRAZO_ESTORNO_H} horas para fazer o estorno e você será avisado aqui para confirmar o recebimento.`
                : `Cancelamento aceito. O pedido #${id} foi cancelado.`
        };
    });
};

/* ---------- LOJA: informar que o estorno foi feito ---------- */

exports.registrarEstorno = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });

    return transacao(res, 'Não foi possível registrar o estorno', async client => {
        const p = await buscarPedido(client, id);
        if (!p) return { erro: 'Pedido não encontrado.', status: 404 };
        if (!['pendente', 'nao_recebido'].includes(p.estorno_status)) return { erro: 'Este pedido não tem estorno pendente.', status: 409 };
        await client.query(`UPDATE public.pedido SET estorno_status = 'aguardando_cliente', estorno_realizado_em = NOW() WHERE id_pedido = $1`, [id]);
        await marcarAvisosComoLidos(client, id, ['estorno_pendente', 'estorno_contestado']);
        return { mensagem: `Estorno do pedido #${id} registrado. O cliente foi avisado no site para confirmar o recebimento.` };
    });
};

/* ---------- CLIENTE: confirmar (ou negar) o recebimento do estorno ---------- */

exports.confirmarEstorno = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });
    const recebido = verdadeiro(req.body?.recebido);

    return transacao(res, 'Não foi possível registrar a sua resposta', async client => {
        const p = await buscarPedido(client, id);
        if (!pedidoDoCliente(p, req)) return { erro: 'Pedido não encontrado.', status: 404 };
        if (p.estorno_status !== 'aguardando_cliente') return { erro: 'Não há estorno aguardando a sua confirmação.', status: 409 };

        if (recebido) {
            await client.query(`UPDATE public.pedido SET estorno_status = 'confirmado', estorno_confirmado_em = NOW() WHERE id_pedido = $1`, [id]);
            return { mensagem: 'Estorno confirmado. Obrigado!' };
        }
        await client.query(`UPDATE public.pedido SET estorno_status = 'nao_recebido' WHERE id_pedido = $1`, [id]);
        await notificarAdmin(client, id, 'estorno_contestado');
        return { mensagem: 'Avisamos a loja que você ainda não recebeu o estorno.' };
    });
};

/* ---------- CLIENTE: confirmar a entrega (até 24h depois de "Entregue") ---------- */

exports.confirmarEntrega = async (req, res) => {
    const id = idDaRota(req);
    if (!id) return res.status(400).json({ sucesso: false, mensagem: 'ID do pedido inválido.' });
    const recebido = verdadeiro(req.body?.recebido);

    return transacao(res, 'Não foi possível registrar a sua resposta', async client => {
        const p = await buscarPedido(client, id);
        if (!pedidoDoCliente(p, req)) return { erro: 'Pedido não encontrado.', status: 404 };
        if (!pedidoEntregue(p.status_pedido) || p.entrega_ou_retirada !== 'entrega' || !p.entregue_em) {
            return { erro: 'Este pedido não está aguardando confirmação de entrega.', status: 409 };
        }
        if (p.confirmacao_entrega) return { erro: 'Você já respondeu sobre a entrega deste pedido.', status: 409 };
        if (!p.dentro_prazo_entrega) return { erro: `O prazo de ${PRAZO_CONFIRMAR_ENTREGA_H} horas para confirmar a entrega já terminou. Se houver algum problema, entre em contato com a loja.`, status: 409 };

        await client.query(
            'UPDATE public.pedido SET confirmacao_entrega = $2, confirmacao_entrega_em = NOW() WHERE id_pedido = $1',
            [id, recebido ? 'recebido' : 'nao_recebido']
        );
        if (!recebido) await notificarAdmin(client, id, 'entrega_nao_recebida');
        return { mensagem: recebido ? 'Entrega confirmada. Obrigado!' : 'Avisamos a loja que você não recebeu o pedido. Ela entrará em contato.' };
    });
};

/* ---------- CLIENTE: central de notificações ---------- */

const diasDesde = data => (Date.now() - new Date(data).getTime()) / 86400000;
const moeda = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataHoraBR = data => new Date(data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

exports.minhasNotificacoes = async (req, res) => {
    try {
        const r = await query(`
            SELECT p.id_pedido, p.data_pedido, p.status_pedido, p.entrega_ou_retirada, p.entregue_em, p.confirmacao_entrega,
                   p.cancelamento_status, p.cancelamento_origem, p.cancelamento_motivo, p.cancelamento_solicitado_em, p.cancelamento_resposta_em,
                   p.estorno_status, p.estorno_prazo, p.estorno_realizado_em, p.estorno_confirmado_em,
                   pg.status_pagamento, pg.valor_total_pagamento AS valor_total,
                   (p.entregue_em + INTERVAL '${PRAZO_CONFIRMAR_ENTREGA_H} hours') AS prazo_entrega,
                   (p.entregue_em IS NOT NULL AND p.entregue_em + INTERVAL '${PRAZO_CONFIRMAR_ENTREGA_H} hours' >= NOW()) AS dentro_prazo_entrega
            FROM public.pedido p
            LEFT JOIN public.pagamento pg ON pg.pedido_id_pedido = p.id_pedido
            WHERE p.cliente_pessoa_cpf_pessoa = $1
            ORDER BY p.id_pedido DESC
            LIMIT 100
        `, [req.usuario.cpf]);

        const itens = [];
        const adicionar = (p, tipo, requerAcao, titulo, texto, extra = {}) =>
            itens.push({ chave: `${tipo}-${p.id_pedido}`, tipo, id_pedido: p.id_pedido, requer_acao: requerAcao, titulo, texto, ...extra });

        for (const p of r.rows) {
            const n = p.id_pedido;
            const cancelado = pedidoCancelado(p.status_pedido);
            const pago = pagamentoConfirmado(p.status_pagamento);

            // 1) Entrega: confirmar em até 24h
            if (!cancelado && pedidoEntregue(p.status_pedido) && p.entrega_ou_retirada === 'entrega' && p.entregue_em && !p.confirmacao_entrega && p.dentro_prazo_entrega) {
                adicionar(p, 'entrega_confirmar', true, `Você recebeu o pedido #${n}?`,
                    `A loja marcou o pedido #${n} como entregue. Confirme se você recebeu. O prazo para responder termina em ${dataHoraBR(p.prazo_entrega)}.`,
                    { prazo: p.prazo_entrega, quando: p.entregue_em, acoes: ['entrega_recebida', 'entrega_nao_recebida'] });
            } else if (p.confirmacao_entrega === 'nao_recebido' && !cancelado) {
                adicionar(p, 'entrega_nao_recebida', false, `Entrega do pedido #${n}`,
                    'Você informou que não recebeu este pedido. A loja foi avisada e vai entrar em contato.', { quando: p.entregue_em });
            }

            // 2) Cancelamento pedido pela loja: o cliente precisa aceitar
            if (p.cancelamento_status === 'aguardando_cliente') {
                const aviso = pago
                    ? ` Como o pagamento já foi confirmado, a loja fará o estorno de ${moeda(p.valor_total)} em até ${PRAZO_ESTORNO_H} horas depois que você aceitar.`
                    : '';
                adicionar(p, 'cancelamento_solicitado', true, `A loja quer cancelar o pedido #${n}`,
                    `Motivo: ${p.cancelamento_motivo || 'não informado'}.${aviso} O pedido só é cancelado se você aceitar.`,
                    { quando: p.cancelamento_solicitado_em, acoes: ['cancelamento_aceitar', 'cancelamento_recusar'] });
            }

            // 3) Estorno
            if (p.estorno_status === 'aguardando_cliente') {
                adicionar(p, 'estorno_confirmar', true, `Confirme o estorno do pedido #${n}`,
                    `A loja informou que fez o estorno de ${moeda(p.valor_total)} em ${dataHoraBR(p.estorno_realizado_em)}. Você recebeu o valor?`,
                    { quando: p.estorno_realizado_em, acoes: ['estorno_recebido', 'estorno_nao_recebido'] });
            } else if (p.estorno_status === 'pendente') {
                adicionar(p, 'estorno_pendente', false, `Estorno do pedido #${n} a caminho`,
                    `O pedido #${n} foi cancelado. A loja tem até ${dataHoraBR(p.estorno_prazo)} para fazer o estorno de ${moeda(p.valor_total)}. Você será avisado aqui para confirmar.`,
                    { prazo: p.estorno_prazo, quando: p.cancelamento_resposta_em });
            } else if (p.estorno_status === 'nao_recebido') {
                adicionar(p, 'estorno_contestado', false, `Estorno do pedido #${n}`,
                    'Você informou que não recebeu o estorno. A loja foi avisada e vai verificar.', { quando: p.estorno_realizado_em });
            } else if (p.estorno_status === 'confirmado' && p.estorno_confirmado_em && diasDesde(p.estorno_confirmado_em) <= 30) {
                adicionar(p, 'estorno_concluido', false, `Estorno do pedido #${n} concluído`,
                    `Você confirmou o recebimento do estorno de ${moeda(p.valor_total)}.`, { quando: p.estorno_confirmado_em });
            }

            // 4) Cancelamentos concluídos sem estorno / recusados (avisos recentes)
            if (cancelado && !p.estorno_status && p.cancelamento_resposta_em && diasDesde(p.cancelamento_resposta_em) <= 30) {
                adicionar(p, 'pedido_cancelado', false, `Pedido #${n} cancelado`,
                    p.cancelamento_origem === 'cliente' ? 'Você cancelou este pedido.' : 'O cancelamento solicitado pela loja foi aceito.',
                    { quando: p.cancelamento_resposta_em });
            }
            if (p.cancelamento_status === 'recusado' && p.cancelamento_resposta_em && diasDesde(p.cancelamento_resposta_em) <= 7) {
                adicionar(p, 'cancelamento_recusado', false, `Cancelamento do pedido #${n} recusado`,
                    'Você recusou o pedido de cancelamento da loja. O pedido segue normalmente.', { quando: p.cancelamento_resposta_em });
            }

            // 5) Pagamento ainda não confirmado: o cliente pode cancelar
            if (!cancelado && !pago && p.cancelamento_status !== 'aguardando_cliente') {
                adicionar(p, 'pagamento_pendente', false, `Pedido #${n} aguardando confirmação do pagamento`,
                    'A loja ainda não confirmou o seu pagamento. Enquanto isso você pode cancelar este pedido.',
                    { quando: p.data_pedido, acoes: ['pedido_cancelar'] });
            }
        }

        itens.sort((a, b) => (b.requer_acao - a.requer_acao) || (new Date(b.quando || 0) - new Date(a.quando || 0)));
        res.json({ sucesso: true, pendentes: itens.filter(i => i.requer_acao).length, notificacoes: itens });
    } catch (erro) {
        console.error('Erro ao montar as notificações do cliente:', erro);
        res.status(500).json({ sucesso: false, mensagem: 'Erro ao carregar as notificações.' });
    }
};
