// servidor/pedidos.js
// Regras comuns à tela de status e ao webhook:
// consulta o pagamento no Mercado Pago, atualiza o pedido no Supabase,
// emite a licença uma única vez e monta os links temporários dos PDFs.

import { ENV } from "./ambiente.js";
import { gerarLicenca } from "./licenca.js";
import { supabaseAtivo, buscarUm, atualizar, inserir, linkAssinado } from "./supabase.js";
import { OFERTAS, PRODUTOS, WHATSAPP, DESCONTO_KIT } from "../assets/catalogo.js";
import { emailAtivo, enviarEntrega, enviarAvisoVenda } from "./email.js";

const PREFIXO = "ifl:";
const bucket = () => ENV.PDF_BUCKET || "produtos";
const PDF_VALIDADE_SEG = 60 * 60 * 24;          // links da tela valem 24 horas
const PDF_VALIDADE_EMAIL_SEG = 60 * 60 * 24 * 7; // links do e-mail valem 7 dias

export async function consultarPagamento(id) {
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${ENV.MP_ACCESS_TOKEN}` },
  });
  if (!r.ok) return null;
  const p = await r.json();
  // Só trata pagamentos feitos por este site e de ofertas que existem no catálogo
  const ref = String(p.external_reference || "");
  if (!ref.startsWith(PREFIXO) || !Object.hasOwn(OFERTAS, ref.slice(PREFIXO.length))) return null;
  return p;
}

const ofertaDe = p => String(p.external_reference).slice(PREFIXO.length);
const emailDe = p => p.metadata?.email || p.payer?.email || "";
const nomeDe = p => p.metadata?.nome || [p.payer?.first_name, p.payer?.last_name].filter(Boolean).join(" ") || "Cliente";
const CAMPOS_LIC = "select=licenca_numero,licenca_chave,licenca_vencimento,nome";
const daLinha = l => ({ numero: l.licenca_numero, chave: l.licenca_chave, vencimento: l.licenca_vencimento, titular: l.nome });

// Licença: se já foi emitida para este pagamento, reaproveita; senão emite e grava.
async function obterLicenca(p, produtos) {
  const pid = String(p.id);
  if (supabaseAtivo()) {
    const existente = await buscarUm("pedidos", `pagamento_id=eq.${pid}&licenca_chave=not.is.null&${CAMPOS_LIC}`);
    if (existente) return daLinha(existente);
  }
  const lic = await gerarLicenca({ nome: nomeDe(p), idPagamento: p.id, dataAprovacao: p.date_approved, produtos });
  if (supabaseAtivo()) {
    // Grava só se ainda estiver vazio; se o webhook e a tela chegarem juntos, vale a primeira
    const gravadas = await atualizar("pedidos", `pagamento_id=eq.${pid}&licenca_chave=is.null`, {
      licenca_numero: lic.numero, licenca_chave: lic.chave, licenca_vencimento: lic.vencimento,
    });
    if (!gravadas?.length) {
      const ja = await buscarUm("pedidos", `pagamento_id=eq.${pid}&${CAMPOS_LIC}`);
      if (ja?.licenca_chave) return daLinha(ja);
    }
  }
  console.log(`[LICENÇA] ${lic.numero} | ${lic.titular} | pagamento ${pid} | vence ${lic.vencimento}`);
  return lic;
}

// Atualiza o pedido e devolve o que a tela de confirmação precisa mostrar
export async function processarPagamento(p, site = "") {
  const oferta = ofertaDe(p);
  const itens = OFERTAS[oferta].itens;
  const resposta = { status: p.status, oferta };
  if (OFERTAS[oferta].servico) resposta.servico = true;

  if (supabaseAtivo()) {
    try {
      // Garante que o pedido existe (caso tenha sido criado antes do Supabase estar ativo)
      await inserir("pedidos", {
        pagamento_id: String(p.id), plano: oferta, valor: p.transaction_amount, status: p.status,
        nome: nomeDe(p), email: emailDe(p), aprovado_em: p.date_approved || null,
      }, { upsertEm: "pagamento_id" });
    } catch (e) { console.error("Falha ao gravar pedido:", e.message); }
  }

  if (p.status !== "approved") return resposta;

  // Um link de download para cada PDF do pedido
  const pdfs = itens.filter(i => PRODUTOS[i].tipo === "pdf");
  if (pdfs.length) {
    resposta.downloads = [];
    for (const id of pdfs) {
      let url = null;
      try { url = await linkAssinado(bucket(), PRODUTOS[id].arquivo, PDF_VALIDADE_SEG); }
      catch (e) { console.error(`Falha no link do PDF ${id}:`, e.message); }
      resposta.downloads.push({ produto: id, titulo: PRODUTOS[id].nome, url });
    }
  }

  // Ferramentas com licença (simulador, calculadora): uma única chave libera todas as compradas
  const ferramentas = itens.filter(id => PRODUTOS[id]?.tipo === "licenca");
  if (ferramentas.length) {
    try {
      resposta.licenca = await obterLicenca(p, ferramentas.map(id => PRODUTOS[id].licenca));
      const raiz = (ENV.URL_SITE || site || "").replace(/\/$/, "") + "/";
      resposta.acessos = ferramentas.map(id => ({ produto: id, nome: PRODUTOS[id].nome, link: raiz + PRODUTOS[id].acesso }));
      if (itens.includes("simulador")) resposta.link_simulador = raiz + "simulador/";
    } catch (e) {
      console.error("Falha ao gerar licença:", e.message);
      resposta.licenca_erro = true;
    }
  }

  resposta.email_enviado = await enviarEmailUmaVez(p, oferta, pdfs, resposta);
  return resposta;
}

// Toda venda aprovada avisa a equipe em contatos@; na consultoria, também registra o contato para o agendamento.
// Uma falha aqui não desfaz a venda nem reenvia o e-mail do cliente.
// Forma de pagamento em português, para o aviso de venda
function formaDe(p) {
  const t = p.payment_type_id;
  if (t === "credit_card") return `cartão de crédito${p.installments > 1 ? ` em ${p.installments}x` : ""}`;
  if (t === "debit_card") return "cartão de débito";
  if (t === "account_money") return "saldo da conta Mercado Pago";
  if (t === "bank_transfer" || p.payment_method_id === "pix") return "Pix";
  return t || "não informado";
}

async function avisarVenda(p, o, resposta) {
  const dados = {
    idPagamento: String(p.id), nome: nomeDe(p), email: emailDe(p), whatsapp: p.metadata?.whatsapp || "",
    oferta: o.servico ? o.nome : o.itens.map(i => PRODUTOS[i].nome).join(" + "),
    detalhe: o.servico ? o.detalhe : (o.kit ? `kit com ${Math.round(DESCONTO_KIT * 100)}% de desconto` : ""),
    valor: p.transaction_amount, servico: Boolean(o.servico), licenca: resposta.licenca || null,
    forma: formaDe(p),
  };
  try { await enviarAvisoVenda(dados); } catch (e) { console.error("Falha ao avisar a venda:", e.message); }
  if (o.servico && supabaseAtivo()) {
    try {
      await inserir("contatos", {
        nome: dados.nome, email: dados.email, whatsapp: dados.whatsapp || "não informado", origem: "consultoria",
        mensagem: `COMPRA CONFIRMADA: ${dados.oferta} (${dados.detalhe}), ${dados.forma}, pagamento ${dados.idPagamento}. Agendar a primeira reunião.`,
      });
    } catch (e) { console.error("Falha ao registrar o contato da consultoria:", e.message); }
  }
}

async function enviarEmailUmaVez(p, oferta, pdfs, resposta) {
  const para = emailDe(p);
  if (!emailAtivo() || !para) return false;
  const pid = String(p.id);
  if (supabaseAtivo()) {
    const ja = await buscarUm("pedidos", `pagamento_id=eq.${pid}&email_enviado_em=not.is.null&select=pagamento_id`);
    if (ja) return true;
    const marcadas = await atualizar("pedidos", `pagamento_id=eq.${pid}&email_enviado_em=is.null`, { email_enviado_em: new Date().toISOString() });
    if (!marcadas?.length) {
      // Se o pedido nem existe no banco (a gravação falhou), não deixa o cliente sem o e-mail:
      // envia assim mesmo; a chave de idempotência do Resend evita e-mail repetido.
      const existe = await buscarUm("pedidos", `pagamento_id=eq.${pid}&select=pagamento_id`);
      if (existe) return true; // outra chamada já está enviando
      console.error(`[PEDIDO] pagamento ${pid} não está na tabela pedidos; enviando o e-mail sem a trava do banco`);
    }
  }
  try {
    const downloads = [];
    for (const id of pdfs) {
      let url = null;
      try { url = await linkAssinado(bucket(), PRODUTOS[id].arquivo, PDF_VALIDADE_EMAIL_SEG); } catch (_) {}
      downloads.push({ titulo: PRODUTOS[id].nome, url: url || resposta.downloads?.find(d => d.produto === id)?.url });
    }
    const o = OFERTAS[oferta];
    await enviarEntrega({
      para, idPagamento: pid, nome: nomeDe(p), oferta: o.nome, servico: o.servico ? o.detalhe : null,
      downloads, licenca: resposta.licenca, acessos: resposta.acessos, whatsapp: WHATSAPP,
    });
    await avisarVenda(p, o, resposta);
    console.log(`[E-MAIL] entrega enviada | pagamento ${pid} | ${para}`);
    return true;
  } catch (e) {
    console.error("Falha ao enviar e-mail:", e.message);
    // libera a trava para tentar de novo no próximo aviso
    if (supabaseAtivo()) { try { await atualizar("pedidos", `pagamento_id=eq.${pid}`, { email_enviado_em: null }); } catch (_) {} }
    return false;
  }
}
