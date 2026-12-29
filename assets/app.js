// assets/app.js
// Comportamento comum a todas as páginas do portal.
// Preços e produtos vêm de assets/catalogo.js. Dados de contato ficam no CONFIG abaixo.

import { OFERTAS, PRODUTOS, LICENCA_MESES, WHATSAPP, somaAvulsa, idKit, DESCONTO_KIT } from "./catalogo.js?v=20261106";

/* ====================================================================
   CONFIG: dados de contato e identificação da empresa
   ==================================================================== */
const CONFIG = {
  // WhatsApp: definido em assets/catalogo.js (vale também para o e-mail de entrega)
  whatsapp: WHATSAPP,
  mensagemWhats: "Olá! Quero saber mais sobre os produtos do Instituto Felipe Lopes.",
  email: "",

  // Identificação exigida para vendas online (Decreto 7.962/2013). Preencha antes de publicar.
  empresa: { razao: "", cnpj: "", endereco: "" },

  // Forma de pagamento:
  //   "checkout"    = o cliente é levado à página do Mercado Pago para pagar (Checkout Pro)
  //   "pix-no-site" = o QR Code Pix aparece na própria página (Checkout Transparente)
  pagamento: "pix-no-site",
  // No modo "pix-no-site", true oferece também cartão de crédito, pago na página segura
  // do Mercado Pago (os dados do cartão nunca passam pelo nosso site).
  cartao: true,

  // Fora destes endereços, a compra entra em modo pré-visualização (pagamento simulado)
  dominiosReais: ["institutofelipelopes.com.br", "workers.dev"],
};
/* ==================================================================== */

const $ = id => document.getElementById(id);
const brl = v => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// preço grande: sem centavos quando é inteiro (47), com centavos quando não é (122,40)
const inteiro = v => Number(v).toLocaleString("pt-BR", Number.isInteger(+v) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const textoLicenca = `${LICENCA_MESES} meses`;
const linkWhats = (msg = CONFIG.mensagemWhats) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;
const DEMO = !CONFIG.dominiosReais.some(d => location.hostname === d || location.hostname.endsWith("." + d));
const CHECKOUT = CONFIG.pagamento === "checkout";
const CARTAO = !CHECKOUT && CONFIG.cartao;
const guardar = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
const ler = k => { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (_) { return null; } };

/* ---------- entrega (usada na janela de compra e na página de retorno) ---------- */
const TEXTO_OK = "Obrigado pela compra. Seu acesso já está liberado.";
const TEXTO_OK_SERVICO = "Obrigado pela confiança. A equipe do Instituto vai entrar em contato pelo WhatsApp informado para agendar a primeira reunião.";
function renderEntrega(s) {
  const caixa = $("entregas");
  caixa.innerHTML = "";
  const servico = OFERTAS[s.oferta]?.servico;
  if ($("ok-texto")) $("ok-texto").textContent = servico ? TEXTO_OK_SERVICO : TEXTO_OK;
  if ($("aviso-links")) $("aviso-links").hidden = servico;
  $("aviso-email").textContent = servico ? "Também enviamos a confirmação para o seu e-mail. Confira a caixa de entrada e o spam." : "Também enviamos tudo para o seu e-mail. Confira a caixa de entrada e o spam.";
  if (servico) {
    const a = document.createElement("a");
    a.className = "btn"; a.rel = "noopener"; a.target = "_blank";
    a.href = linkWhats(`Olá! Contratei a ${OFERTAS[s.oferta].nome} (${OFERTAS[s.oferta].detalhe}) pelo site e quero agendar a primeira reunião.`);
    a.textContent = "Agendar agora pelo WhatsApp";
    caixa.appendChild(a);
  }
  (s.downloads || []).forEach(d => {
    const a = document.createElement("a");
    a.className = "btn";
    a.rel = "noopener"; a.target = "_blank";
    if (d.url) { a.href = d.url; a.textContent = `Baixar ${d.titulo}`; }
    else { a.href = linkWhats(`Olá! Paguei e preciso receber o arquivo ${d.titulo}.`); a.textContent = `Receber ${d.titulo} pelo WhatsApp`; }
    caixa.appendChild(a);
  });
  // Ferramentas com licença (simulador e calculadora): uma chave libera todas as compradas
  const itens = OFERTAS[s.oferta]?.itens || [];
  const ferramentas = itens.filter(i => PRODUTOS[i]?.tipo === "licenca");
  const temLic = ferramentas.length > 0;
  $("bloco-licenca").hidden = !(temLic && s.licenca);
  $("lic-erro").hidden = !(temLic && !s.licenca);
  if (temLic && s.licenca) {
    $("lic-produtos").textContent = ferramentas.map(i => PRODUTOS[i].nome).join(" e ");
    $("lic-numero").textContent = s.licenca.numero;
    $("lic-venc").textContent = String(s.licenca.vencimento).split("-").reverse().join("/");
    $("lic-chave").value = s.licenca.chave;
    const chave = "?chave=" + encodeURIComponent(s.licenca.chave);
    const link = id => (s.acessos || []).find(a => a.produto === id)?.link || PRODUTOS[id].acesso;
    $("btn-simulador").hidden = !itens.includes("simulador");
    $("btn-simulador").href = link("simulador") + chave;
    $("btn-calculadora").hidden = !itens.includes("calculadora");
    $("btn-calculadora").href = link("calculadora") + chave;
  }
  $("aviso-email").hidden = !s.email_enviado;
}
async function copiar(campo, btn, rotulo) {
  try { await navigator.clipboard.writeText(campo.value); }
  catch (_) { campo.select(); document.execCommand("copy"); }
  btn.textContent = "Copiado";
  setTimeout(() => (btn.textContent = rotulo), 2000);
}
const entregaDemo = id => {
  const o = OFERTAS[id];
  return {
    status: "approved", oferta: id,
    downloads: o.itens.filter(i => PRODUTOS[i].tipo === "pdf").map(i => ({ produto: i, titulo: PRODUTOS[i].nome, url: "#" })),
    licenca: o.itens.some(i => PRODUTOS[i].tipo === "licenca") ? { numero: "RC-261010-DEMO", vencimento: "2027-10-10", chave: "RC1.EXEMPLO-DE-CHAVE-GERADA-AUTOMATICAMENTE-APOS-O-PAGAMENTO" } : null,
  };
};

/* ---------- preços e textos do catálogo ---------- */
document.querySelectorAll("[data-preco]").forEach(el => (el.textContent = inteiro(OFERTAS[el.dataset.preco].preco)));
document.querySelectorAll("[data-preco-brl]").forEach(el => (el.textContent = brl(OFERTAS[el.dataset.precoBrl].preco)));
document.querySelectorAll("[data-de]").forEach(el => {
  const o = OFERTAS[el.dataset.de];
  const valor = o.de || (o.itens.length > 1 ? somaAvulsa(el.dataset.de) : 0);
  if (valor > o.preco) el.querySelector("span").textContent = brl(valor);
  else el.hidden = true;
});
document.querySelectorAll("[data-economia]").forEach(el => {
  const id = el.dataset.economia, eco = somaAvulsa(id) - OFERTAS[id].preco;
  if (eco > 0) el.querySelector("span").textContent = brl(eco); else el.hidden = true;
});
document.querySelectorAll("[data-licenca]").forEach(el => (el.textContent = textoLicenca));

/* ---------- WhatsApp e dados da empresa ---------- */
document.querySelectorAll(".js-whats").forEach(a => { a.href = linkWhats(); a.target = "_blank"; a.rel = "noopener"; });
document.querySelectorAll(".js-whats-credito-pag").forEach(a => { a.href = linkWhats("Olá! Comprei o Manual do Empregador e quero usar o valor como crédito na consultoria."); a.target = "_blank"; a.rel = "noopener"; });
const emp = CONFIG.empresa;
document.querySelectorAll("[data-empresa]").forEach(el => {
  const partes = [emp.razao, emp.cnpj && `CNPJ ${emp.cnpj}`, emp.endereco].filter(Boolean);
  if (partes.length) el.textContent = partes.join(", "); else el.hidden = true;
});
document.querySelectorAll("[data-email]").forEach(el => {
  if (CONFIG.email) { el.textContent = CONFIG.email; el.href = "mailto:" + CONFIG.email; } else el.hidden = true;
});

/* ---------- menu no celular ---------- */
(() => {
  const b = document.querySelector(".abrir-menu"), nav = document.querySelector(".topo nav");
  if (!b || !nav) return;
  b.addEventListener("click", () => {
    const aberto = nav.classList.toggle("aberto");
    b.setAttribute("aria-expanded", aberto);
  });
})();

/* ---------- carrossel da vitrine ---------- */
(() => {
  const trilho = $("trilho-c");
  if (!trilho) return;
  const slides = [...trilho.children];
  const abas = [...document.querySelectorAll(".abas-c button")];
  let atual = 0;
  function ir(i) {
    atual = (i + slides.length) % slides.length;
    trilho.style.transform = `translateX(-${atual * 100}%)`;
    slides.forEach((s, n) => { const fora = n !== atual; s.toggleAttribute("inert", fora); s.setAttribute("aria-hidden", fora); });
    abas.forEach((a, n) => a.setAttribute("aria-current", n === atual));
  }
  $("c-ant").addEventListener("click", () => ir(atual - 1));
  $("c-prox").addEventListener("click", () => ir(atual + 1));
  abas.forEach((a, n) => a.addEventListener("click", () => ir(n)));
  let x0 = null;
  trilho.addEventListener("touchstart", e => (x0 = e.touches[0].clientX), { passive: true });
  trilho.addEventListener("touchend", e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) ir(atual + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  ir(0);
})();

/* ---------- depoimentos (faixa contínua) ---------- */
(() => {
  const t = $("trilho-depoimentos");
  if (!t) return;
  const originais = [...t.children];
  originais.forEach(c => { const k = c.cloneNode(true); k.setAttribute("aria-hidden", "true"); t.appendChild(k); });
})();

/* ---------- consultoria: botão do pacote já marca a opção no formulário ---------- */
document.querySelectorAll("[data-pacote]").forEach(b => b.addEventListener("click", () => {
  const r = document.querySelector(`input[name="interesse"][value="${b.dataset.pacote}"]`);
  if (r) r.checked = true;
}));

/* ---------- consultoria: o porte escolhido no pacote Ouro define preço e oferta ---------- */
document.querySelectorAll("[data-porte-ouro]").forEach(sel => {
  const card = sel.closest(".pacote"), preco = card.querySelector("[data-preco-ouro]"), comprar = card.querySelector("[data-comprar]"), consulta = card.querySelector(".sob-consulta");
  const aplicar = () => {
    const id = sel.value, o = OFERTAS[id];
    comprar.hidden = !o; consulta.hidden = Boolean(o);
    preco.closest(".preco").hidden = !o;
    if (o) { comprar.dataset.comprar = id; preco.textContent = inteiro(o.preco); }
  };
  sel.addEventListener("change", aplicar);
  aplicar();
});

/* ---------- formulários (contato e lista de espera) ---------- */
document.querySelectorAll("form[data-origem]").forEach(form => {
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = form.elements, origem = form.dataset.origem;
    const interesses = [...form.querySelectorAll('input[name="interesse"]:checked')].map(i => i.value);
    const msg = [f.msg?.value, interesses.length ? `${origem === "consultoria" ? "Pacote" : "Interesse"}: ${interesses.join(", ")}` : "", f.porte?.value ? `Colaboradores: ${f.porte.value}` : ""].filter(Boolean).join("\n");
    const dados = { nome: f.nome.value, email: f.email.value, whats: f.whats.value, msg, site: f.site.value, origem };
    let salvo = false;
    if (location.protocol.startsWith("http") && !DEMO) {
      try {
        const r = await fetch("api/contato", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });
        salvo = (await r.json()).salvo === true;
      } catch (_) {}
    }
    if (origem === "cursos" && (salvo || DEMO)) {
      form.hidden = true;
      form.nextElementSibling?.removeAttribute("hidden");
      return;
    }
    const abertura = { cursos: "Quero ser avisado sobre os cursos do Instituto Felipe Lopes.", consultoria: "Tenho interesse na consultoria para empresas do Instituto Felipe Lopes." }[origem] || "Gostaria de falar com a equipe do Instituto Felipe Lopes.";
    const texto = `Olá! ${abertura}\n\nNome: ${dados.nome}\nE-mail: ${dados.email}\nWhatsApp: ${dados.whats}` + (msg ? `\n\n${msg}` : "");
    window.open(linkWhats(texto), "_blank");
  });
});

/* ====================================================================
   COMPRA VIA PIX
   ==================================================================== */
const JANELA = `
<div class="modal" id="modal-pix" role="dialog" aria-modal="true" aria-labelledby="pix-titulo">
  <div class="janela">
    <button class="fechar" type="button" aria-label="Fechar" data-fechar>&times;</button>
    <div class="demo-aviso" id="demo-aviso" hidden>Pré-visualização: o pagamento é simulado. No site publicado, a cobrança é real.</div>

    <div class="etapa ativa" id="etapa-dados">
      <h3 id="pix-titulo">Finalizar compra</h3>
      <div class="pedido">
        <div class="pedido-rotulo">Seu pedido</div>
        <div class="principal" id="principal"></div>
        <div class="oferta-caixa" id="oferta-caixa">
          <div class="oc-t">Oferta do caixa: <b>15% de desconto</b></div>
          <p class="dica-kit" id="dica-kit"></p>
          <div class="escolha" id="escolha"></div>
        </div>
        <div class="totais" id="totais"></div>
        <p class="lancamento" id="pedido-lancamento">Condição de lançamento</p>
      </div>
      <form id="form-pix" novalidate>
        <label>Nome completo <em>*</em><input name="nome" required autocomplete="name"></label>
        <label>E-mail <em>*</em><input name="email" type="email" required autocomplete="email"></label>
        <label id="campo-whats">WhatsApp <em>*</em><input name="whats" type="tel" autocomplete="tel" placeholder="(81) 99999-9999"></label>
        <fieldset class="formas" id="formas" hidden>
          <legend>Forma de pagamento</legend>
          <label><input type="radio" name="forma" value="pix" checked><div><b>Pix</b><span id="desc-pix">QR Code aqui mesmo no site, acesso na hora.</span></div></label>
          <label><input type="radio" name="forma" value="cartao"><div><b>Cartão de crédito</b><span>Em até 12x, na página segura do Mercado Pago.</span></div></label>
        </fieldset>
        <label id="campo-cpf"><span id="rotulo-doc">CPF</span> <em>*</em><input name="cpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00"></label>
        <p class="erro" id="pix-erro" role="alert"></p>
        <button class="btn" type="submit" id="btn-gerar">Gerar QR Code Pix</button>
        <p class="aviso" id="aviso-pagamento">O CPF é exigido pelo Mercado Pago para emitir a cobrança Pix. A licença das ferramentas, quando incluída, sai no nome informado.</p>
        <p class="aviso" id="nota-credito" hidden>Comprou o Manual do Empregador nos últimos 30 dias? <a class="js-whats-credito" href="#">Fale com a equipe antes de pagar</a> para abater o valor do e-book.</p>
      </form>
    </div>

    <div class="etapa" id="etapa-qr">
      <h3>Pague com Pix</h3>
      <p class="resumo">Valor: <strong id="pix-valor-2"></strong>, válido por <strong id="pix-tempo">30:00</strong></p>
      <img class="qr" id="pix-img" alt="QR Code Pix para pagamento">
      <label for="pix-codigo">Ou use o Pix copia e cola:</label>
      <div class="copia"><input id="pix-codigo" readonly><button type="button" id="btn-copiar">Copiar</button></div>
      <div class="aguardando" aria-live="polite"><i></i><span>Aguardando o pagamento...</span></div>
      <ol class="passos">
        <li>Abra o app do seu banco e escolha pagar com Pix.</li>
        <li>Escaneie o QR Code ou cole o código copiado.</li>
        <li>Confirme o pagamento. Esta tela atualiza sozinha.</li>
      </ol>
      <button class="btn-demo" type="button" id="btn-simular-pago" hidden>Pré-visualização: simular pagamento aprovado</button>
    </div>

    <div class="etapa ok" id="etapa-ok">
      <div class="icone" aria-hidden="true">✓</div>
      <h3>Pagamento confirmado</h3>
      <p class="resumo" id="ok-texto">Obrigado pela compra. Seu acesso já está liberado.</p>
      <div class="entregas" id="entregas"></div>
      <div class="licenca" id="bloco-licenca" hidden>
        <p><b>Sua licença: <span id="lic-produtos">Simulador Regime Certo</span></b><br>Nº <span id="lic-numero"></span>, válida até <span id="lic-venc"></span></p>
        <textarea id="lic-chave" readonly aria-label="Chave de licença"></textarea>
        <div class="botoes">
          <button class="btn btn-contorno" type="button" id="btn-copiar-lic">Copiar chave</button>
          <a class="btn" id="btn-simulador" href="simulador/" target="_blank" rel="noopener">Abrir simulador</a>
          <a class="btn" id="btn-calculadora" href="calculadora-advocacia/" target="_blank" rel="noopener" hidden>Abrir a calculadora</a>
        </div>
        <p class="aviso" style="margin-top:10px">Guarde esta chave. Você vai precisar dela se acessar a ferramenta em outro navegador.</p>
      </div>
      <p class="aviso" id="aviso-email" hidden>Também enviamos tudo para o seu e-mail. Confira a caixa de entrada e o spam.</p>
      <p class="aviso" id="aviso-links">Os links desta tela valem por 24 horas. Baixe e guarde os arquivos.</p>
      <p class="aviso" id="lic-erro" hidden style="margin-top:10px">Sua licença será enviada pelo WhatsApp em instantes.</p>
      <p class="aviso" style="margin-top:12px">Alguma dificuldade? <a class="js-whats-modal" href="#">Fale conosco pelo WhatsApp</a>.</p>
    </div>

    <div class="etapa" id="etapa-expirado">
      <h3>O Pix expirou</h3>
      <p class="resumo">O prazo para pagamento terminou. Gere um novo QR Code para continuar.</p>
      <button class="btn" type="button" id="btn-novo">Gerar novo Pix</button>
    </div>
  </div>
</div>`;

(() => {
  const botoesCompra = document.querySelectorAll("[data-comprar]");
  if (!botoesCompra.length) return;
  document.body.insertAdjacentHTML("beforeend", JANELA);
  document.querySelectorAll(".js-whats-modal").forEach(a => { a.href = linkWhats(); a.target = "_blank"; a.rel = "noopener"; });
  document.querySelectorAll(".js-whats-credito").forEach(a => { a.href = linkWhats("Olá! Comprei o Manual do Empregador e quero usar o valor como crédito na consultoria."); a.target = "_blank"; a.rel = "noopener"; });

  const modal = $("modal-pix"), form = $("form-pix"), erro = $("pix-erro"), btnGerar = $("btn-gerar");
  let inicial = null, consulta = null, relogio = null, ultimoFoco = null;

  const AVISO_PIX_PRODUTO = $("aviso-pagamento").textContent;
  const AVISO_PIX_SERVICO = "O CPF ou CNPJ é exigido pelo Mercado Pago para emitir a cobrança Pix. Depois da confirmação, a equipe entra em contato pelo WhatsApp para agendar a primeira reunião.";
  let servico = false; // true quando a janela foi aberta por um pacote de consultoria
  const AVISO_PIX_ATUAL = () => servico ? AVISO_PIX_SERVICO : AVISO_PIX_PRODUTO;
  const AVISO_MP = "Você será levado ao site do Mercado Pago para pagar. Depois do pagamento, volta para cá e recebe o acesso, que também vai para o seu e-mail. A licença das ferramentas, quando incluída, sai no nome informado.";
  const AVISO_CARTAO_PRODUTO = "Você será levado à página segura do Mercado Pago para pagar com cartão de crédito. Os dados do cartão são digitados lá, não neste site. Depois da aprovação, volta para cá e recebe o acesso, que também vai para o seu e-mail.";
  const AVISO_CARTAO_SERVICO = "Você será levado à página segura do Mercado Pago para pagar com cartão de crédito em até 12x. Os dados do cartão são digitados lá, não neste site. Depois da aprovação, a equipe entra em contato pelo WhatsApp para agendar a primeira reunião.";
  // pagamento fora do site: modo checkout inteiro ou cartão escolhido na janela
  const vaiAoMP = () => CHECKOUT || (CARTAO && form.forma.value === "cartao");
  const rotuloBotao = () => CHECKOUT ? "Continuar para o pagamento" : vaiAoMP() ? "Pagar com cartão no Mercado Pago" : "Gerar QR Code Pix";
  function ajustarForma() {
    $("campo-cpf").hidden = vaiAoMP();
    $("aviso-pagamento").textContent = CHECKOUT ? AVISO_MP : vaiAoMP() ? (servico ? AVISO_CARTAO_SERVICO : AVISO_CARTAO_PRODUTO) : AVISO_PIX_ATUAL();
    btnGerar.textContent = rotuloBotao();
  }
  $("formas").hidden = !CARTAO;
  form.querySelectorAll('input[name="forma"]').forEach(r => r.addEventListener("change", () => { erro.textContent = ""; ajustarForma(); }));
  ajustarForma();

  // Oferta do caixa: o produto escolhido fica fixo no topo; os outros aparecem como opção.
  // Levando 2 ou mais no mesmo pedido, o pedido inteiro tem DESCONTO_KIT (oferta "kit-...").
  const PCT = Math.round(DESCONTO_KIT * 100) + "%";
  let principal = null, caixas = [];
  const selecionados = () => [principal, ...caixas.filter(c => c.checked).map(c => c.value)];
  const ofertaAtual = () => servico ? inicial : idKit(selecionados());

  function montarEscolha(extrasMarcados) {
    $("principal").innerHTML = `<span>${PRODUTOS[principal].nome}</span><b>${brl(OFERTAS[principal].preco)}</b>`;
    $("escolha").innerHTML = Object.keys(PRODUTOS).filter(p => p !== principal && !PRODUTOS[p].gratuito).map(p =>
      `<label class="item-pedido"><input type="checkbox" value="${p}"${extrasMarcados.includes(p) ? " checked" : ""}><span>${PRODUTOS[p].nome}</span><b>+ ${brl(OFERTAS[p].preco)}</b></label>`).join("");
    caixas = [...$("escolha").querySelectorAll("input")];
    caixas.forEach(c => c.addEventListener("change", atualizarResumo));
  }

  function atualizarResumo() {
    const sel = selecionados(), o = OFERTAS[ofertaAtual()];
    caixas.forEach(c => c.closest("label").classList.toggle("marcado", c.checked));
    const soma = sel.reduce((t, p) => t + OFERTAS[p].preco, 0);
    $("dica-kit").innerHTML = sel.length === 1
      ? `Inclua mais um produto e o desconto de ${PCT} vale para o pedido inteiro. Escolha abaixo:`
      : `<b>Desconto de ${PCT} aplicado</b> em todo o pedido.`;
    $("totais").innerHTML = (o.kit
      ? `<div><span>Subtotal</span><s>${brl(soma)}</s></div><div class="desc"><span>Desconto de ${PCT}</span><span>− ${brl(soma - o.preco)}</span></div>` : "")
      + `<div class="total"><span>Total</span><strong id="pix-valor">${brl(o.preco)}</strong></div>`;
  }

  function etapa(id) { modal.querySelectorAll(".etapa").forEach(e => e.classList.toggle("ativa", e.id === id)); }
  function parar() { clearInterval(consulta); clearInterval(relogio); }

  function abrir(id) {
    inicial = OFERTAS[id] ? id : "manual";
    servico = Boolean(OFERTAS[inicial].servico);
    $("oferta-caixa").hidden = servico;
    $("pedido-lancamento").hidden = servico;
    $("nota-credito").hidden = !servico;
    $("rotulo-doc").textContent = servico ? "CPF ou CNPJ" : "CPF";
    $("desc-pix").textContent = servico ? "QR Code aqui mesmo no site, confirmação na hora." : "QR Code aqui mesmo no site, acesso na hora.";
    form.cpf.maxLength = servico ? 18 : 14;
    form.cpf.placeholder = servico ? "CPF ou CNPJ da empresa" : "000.000.000-00";
    if (servico) {
      const o = OFERTAS[inicial];
      $("principal").innerHTML = `<span>${o.nome}<small style="display:block;opacity:.75">${o.detalhe}</small></span><b>${brl(o.preco)}</b>`;
      $("totais").innerHTML = `<div class="total"><span>Total</span><strong id="pix-valor">${brl(o.preco)}</strong></div>`;
    } else {
      const itens = OFERTAS[inicial].itens;
      principal = itens[0];
      montarEscolha(itens.slice(1));
      atualizarResumo();
    }
    ajustarForma();
    ultimoFoco = document.activeElement;
    etapa("etapa-dados"); erro.textContent = "";
    $("demo-aviso").hidden = !DEMO;
    modal.classList.add("aberto");
    document.body.style.overflow = "hidden";
    form.nome.focus();
  }
  function fechar() {
    parar();
    modal.classList.remove("aberto");
    document.body.style.overflow = "";
    ultimoFoco && ultimoFoco.focus();
  }

  botoesCompra.forEach(b => b.addEventListener("click", e => { e.preventDefault(); abrir(b.dataset.comprar); }));
  $("btn-novo").addEventListener("click", () => etapa("etapa-dados"));
  modal.addEventListener("click", e => { if (e.target === modal || e.target.hasAttribute("data-fechar")) fechar(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && modal.classList.contains("aberto")) fechar(); });

  form.cpf.addEventListener("input", e => {
    let v = e.target.value.replace(/\D/g, "").slice(0, servico ? 14 : 11);
    if (v.length > 11) v = v.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
    else v = v.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    e.target.value = v;
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    erro.textContent = "";
    if (form.nome.value.trim().split(/\s+/).length < 2) { erro.textContent = "Informe nome e sobrenome."; return; }
    if (!form.email.value || !form.email.checkValidity()) { erro.textContent = "Informe um e-mail válido."; return; }
    if (form.whats.value.replace(/\D/g, "").length < 10) { erro.textContent = servico ? "Informe o WhatsApp com DDD, para agendarmos a primeira reunião." : "Informe o WhatsApp com DDD, para falarmos com você se precisar."; return; }
    const doc = form.cpf.value.replace(/\D/g, "").length;
    if (!vaiAoMP() && !(doc === 11 || (servico && doc === 14))) { erro.textContent = servico ? "Informe o CPF ou o CNPJ completo." : "Informe o CPF completo."; return; }

    const foraDoSite = vaiAoMP();
    btnGerar.disabled = true; btnGerar.textContent = foraDoSite ? "Abrindo o Mercado Pago..." : "Gerando Pix...";
    const dados = { nome: form.nome.value.trim(), email: form.email.value.trim(), cpf: form.cpf.value, oferta: ofertaAtual() };
    dados.whats = form.whats.value.trim();
    if (CARTAO && foraDoSite) { dados.forma = "cartao"; delete dados.cpf; }
    guardar("ifl-compra", { email: dados.email, oferta: dados.oferta });
    try {
      if (foraDoSite) {
        // Checkout Pro: cria a preferência e leva o cliente à página do Mercado Pago (cartão, ou tudo no modo checkout)
        if (DEMO) { await new Promise(r => setTimeout(r, 500)); location.href = `obrigado.html?demo=1&oferta=${encodeURIComponent(dados.oferta)}`; return; }
        const r = await fetch("api/criar-pagamento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });
        const d = await r.json();
        if (!r.ok || !d.url) throw new Error(d.erro || "Não foi possível abrir o pagamento.");
        location.href = d.url;
        return;
      }
      if (DEMO) { await new Promise(r => setTimeout(r, 600)); mostrarQr(pixDemo(dados.oferta)); return; }
      const r = await fetch("api/criar-pix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro || "Não foi possível gerar o Pix.");
      mostrarQr(d);
    } catch (err) {
      erro.textContent = err.message || "Não foi possível iniciar o pagamento. Tente novamente.";
    } finally {
      btnGerar.disabled = false; btnGerar.textContent = rotuloBotao();
    }
  });

  function mostrarQr(d) {
    $("pix-img").src = d.qr_code_base64.startsWith("data:") ? d.qr_code_base64 : "data:image/png;base64," + d.qr_code_base64;
    $("pix-codigo").value = d.qr_code;
    $("pix-valor-2").textContent = brl(d.valor);
    $("btn-simular-pago").hidden = !DEMO;
    etapa("etapa-qr");

    const fim = d.expira_em && !isNaN(new Date(d.expira_em)) ? new Date(d.expira_em).getTime() : Date.now() + 30 * 60000;
    const tic = () => {
      const s = Math.max(0, Math.round((fim - Date.now()) / 1000));
      $("pix-tempo").textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
      if (s === 0) { parar(); etapa("etapa-expirado"); }
    };
    parar(); tic(); relogio = setInterval(tic, 1000);
    if (DEMO) return;

    consulta = setInterval(async () => {
      try {
        const r = await fetch("api/status-pix?id=" + encodeURIComponent(d.id) + "&email=" + encodeURIComponent(form.email.value.trim()));
        const s = await r.json();
        if (s.status === "approved") { parar(); aprovado(s); }
        else if (["cancelled", "rejected", "expired"].includes(s.status)) { parar(); etapa("etapa-expirado"); }
      } catch (_) { /* tenta de novo na próxima rodada */ }
    }, 5000);
  }

  function aprovado(s) {
    renderEntrega(s);
    etapa("etapa-ok");
  }

  $("btn-copiar").addEventListener("click", () => copiar($("pix-codigo"), $("btn-copiar"), "Copiar"));
  $("btn-copiar-lic").addEventListener("click", () => copiar($("lic-chave"), $("btn-copiar-lic"), "Copiar chave"));

  /* ---------- pré-visualização (sem cobrança real) ---------- */
  function pixDemo(id) {
    let cel = "";
    for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) {
      const canto = (x < 7 && y < 7) || (x > 17 && y < 7) || (x < 7 && y > 17);
      const borda = canto && (x % 18 === 0 || y % 18 === 0 || x % 18 === 6 || y % 18 === 6 || (x % 18 > 1 && x % 18 < 5 && y % 18 > 1 && y % 18 < 5));
      if (canto ? borda : ((x * 7 + y * 13 + x * y) % 3 === 0)) cel += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 27 27"><rect x="-1" y="-1" width="27" height="27" fill="#fff"/><g fill="#2b2627">${cel}</g></svg>`;
    return { id: "demo", oferta: id, valor: OFERTAS[id].preco, qr_code_base64: "data:image/svg+xml;base64," + btoa(svg),
      qr_code: "00020126580014BR.GOV.BCB.PIX-EXEMPLO-DE-PRE-VISUALIZACAO", expira_em: new Date(Date.now() + 30 * 60000).toISOString() };
  }
  $("btn-simular-pago").addEventListener("click", () => { parar(); aprovado(entregaDemo(ofertaAtual())); });
})();

/* ====================================================================
   PÁGINA DE RETORNO DO MERCADO PAGO (obrigado.html)
   O Mercado Pago devolve o cliente com ?payment_id=...&status=...
   A página consulta o pagamento e mostra a entrega quando aprovado.
   ==================================================================== */
(() => {
  const pagina = $("pagina-obrigado");
  if (!pagina) return;
  const q = new URLSearchParams(location.search);
  const id = (q.get("payment_id") || q.get("collection_id") || "").replace(/\D/g, "");
  const salvo = ler("ifl-compra") || {};
  const estados = ["obg-carregando", "obg-pendente", "obg-aprovado", "obg-recusado", "obg-email"];
  const mostrar = e => estados.forEach(x => { const el = $(x); if (el) el.hidden = x !== e; });
  $("btn-copiar-lic").addEventListener("click", () => copiar($("lic-chave"), $("btn-copiar-lic"), "Copiar chave"));
  document.querySelectorAll(".js-whats-obg").forEach(a => { a.href = linkWhats("Olá! Fiz um pagamento no site do Instituto e preciso de ajuda com o acesso."); a.target = "_blank"; a.rel = "noopener"; });

  if (q.get("demo") && OFERTAS[q.get("oferta")]) {
    $("demo-obg").hidden = false;
    renderEntrega(entregaDemo(q.get("oferta")));
    mostrar("obg-aprovado");
    return;
  }
  if (!id) { mostrar("obg-recusado"); return; }

  let email = salvo.email || "";
  let tentativas = 0, timer = null;
  async function consultar() {
    tentativas++;
    try {
      const r = await fetch(`api/status-pix?id=${id}&email=${encodeURIComponent(email)}`, { cache: "no-store" });
      const s = await r.json();
      if (s.status === "approved") {
        if (s.confirme_email) { mostrar("obg-email"); return; }
        renderEntrega(s); mostrar("obg-aprovado"); return;
      }
      if (["rejected", "cancelled", "refunded", "charged_back"].includes(s.status)) { mostrar("obg-recusado"); return; }
      mostrar("obg-pendente");
    } catch (_) { mostrar("obg-pendente"); }
    if (tentativas < 120) timer = setTimeout(consultar, 5000); // até 10 minutos
  }
  $("form-confirma-email").addEventListener("submit", e => {
    e.preventDefault();
    email = e.target.email.value.trim();
    guardar("ifl-compra", { ...salvo, email });
    clearTimeout(timer); tentativas = 0; mostrar("obg-carregando"); consultar();
  });
  mostrar("obg-carregando");
  consultar();
})();
