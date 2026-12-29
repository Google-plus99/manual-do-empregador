// assets/calculadora-licenca.js
// Licença da Calculadora da Advocacia: mesma chave RC1 do simulador (ECDSA P-256), que precisa
// trazer "adv" na lista de ferramentas (campo p). A verificação é feita no navegador, com a chave pública.

const CHAVE_PUBLICA = { kty: "EC", x: "NSjLHwgVzBBXfeCI1YkhMqnqx3NYwtlZI7OBmlQlOHg", y: "bL_et3XvwvofgLFG89dzSe4TzEWywBl_WtNpFvAiDQI", crv: "P-256" };
const REVOGADAS = [];
// Versão gratuita (decidida em 29/12/2026): abre sem pedir a chave. Para voltar a cobrar, mude para false
// e reative a oferta em assets/catalogo.js (PRODUTOS.calculadora.gratuito).
const GRATUITA = true;
const GUARDA = "ifl_calc_adv_licenca";
const ACEITE = "ifl_calc_adv_termos_2026-12";

const $ = id => document.getElementById(id);
const guarda = {
  get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} },
  del: k => { try { localStorage.removeItem(k); } catch (_) {} },
};
const b64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const erro = (code, d) => Object.assign(new Error(code), { code, d });
const dataBR = iso => String(iso || "").split("-").reverse().join("/");

const MSG = {
  formato: 'Chave inválida. Copie a chave inteira, do "RC1." até o último caractere.',
  assinatura: "Esta chave não foi emitida pelo Instituto Felipe Lopes. Confira se copiou exatamente como recebeu.",
  produto: "Esta chave é de outra ferramenta do Instituto e não inclui a Calculadora da Advocacia.",
  vencida: "Esta licença venceu. Fale com a equipe para renovar.",
  revogada: "Esta licença foi cancelada. Fale com a equipe.",
  dominio: "Esta licença não vale para este endereço.",
  cripto: "Este navegador não permite verificar a licença. Abra a calculadora pelo endereço seguro (https) em um navegador atualizado.",
  termos: "Para continuar, aceite os termos de uso.",
};

export async function verificar(chave) {
  chave = String(chave || "").replace(/\s+/g, "");
  const p = chave.split(".");
  if (p.length !== 3 || p[0] !== "RC1") throw erro("formato");
  if (!(window.crypto && crypto.subtle)) throw erro("cripto");
  let d, ok = false;
  try {
    const pk = await crypto.subtle.importKey("jwk", { ...CHAVE_PUBLICA, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pk, b64u(p[2]), new TextEncoder().encode(p[0] + "." + p[1]));
    d = JSON.parse(new TextDecoder().decode(b64u(p[1])));
  } catch (_) { throw erro("formato"); }
  if (!ok) throw erro("assinatura");
  if (!Array.isArray(d.p) || !d.p.includes("adv")) throw erro("produto", d);
  if (REVOGADAS.includes(d.i)) throw erro("revogada", d);
  if (d.e && new Date(d.e + "T23:59:59") < new Date()) throw erro("vencida", d);
  if (d.h) {
    const host = location.hostname.toLowerCase();
    const okHost = String(d.h).split(",").map(h => h.trim().toLowerCase()).filter(Boolean).some(h => host === h || host.endsWith("." + h));
    if (!okHost) throw erro("dominio", d);
  }
  return d;
}

function liberar(d) {
  $("gate").hidden = true;
  $("conteudo").inert = false;
  $("licenca-info").hidden = false;
  $("li-numero").textContent = d.i;
  $("li-titular").textContent = d.n;
  $("li-venc").textContent = dataBR(d.e);
  const tit = document.querySelector('[name="titular"]');
  if (tit && !tit.value) { tit.value = d.n || ""; tit.dispatchEvent(new Event("input", { bubbles: true })); }
}

function bloquear(msg) {
  $("gate").hidden = false;
  $("conteudo").inert = true;
  $("licenca-info").hidden = true;
  $("gate-erro").textContent = msg || "";
  setTimeout(() => $("gate-chave").focus(), 50);
}

async function ativar() {
  const chave = $("gate-chave").value.replace(/\s+/g, "");
  if (!$("gate-aceite").checked) { $("gate-erro").textContent = MSG.termos; return; }
  try {
    const d = await verificar(chave);
    guarda.set(GUARDA, chave); guarda.set(ACEITE, "1");
    liberar(d);
  } catch (e) {
    $("gate-erro").textContent = (MSG[e.code] || MSG.formato) + (e.code === "vencida" && e.d ? ` Vencimento: ${dataBR(e.d.e)}.` : "");
  }
}

function relatorio() {
  const tit = document.querySelector('[name="titular"]');
  $("rel-titular").textContent = tit?.value || "";
  $("rel-data").textContent = "Gerado em " + new Date().toLocaleDateString("pt-BR");
  const f = document.getElementById("calc-form");
  if (f && $("rel-dados")) {
    const v = n => f.elements[n]?.value || "";
    const iss = v("issModo") === "fixo" ? `ISS fixo da sociedade R$ ${v("issFixo")}` : `ISS da sociedade ${v("issPercentual")}%`;
    const pluri = f.elements.tipoSociedade?.value === "pluripessoal";
    const n = Number(v("nSocios")) || 2;
    const soc = pluri
      ? `sociedade com ${n} sócios (` + Array.from({ length: n }, (_, i) => `${v("socioNome" + (i + 1)) || "Sócio " + (i + 1)}: ${v("socioPart" + (i + 1))}% dos lucros, pró-labore R$ ${v("socioPL" + (i + 1))}`).join("; ") + ")"
      : `sociedade unipessoal, pró-labore R$ ${v("prolabore")}`;
    const reg = { simples: "regime atual Simples Nacional", presumido: "regime atual Lucro Presumido" }[v("regime")] || "sem sociedade, comparação dos regimes";
    $("rel-dados").textContent = `Dados informados: regras de 2027; ${reg}; honorários contratuais R$ ${v("honorarios")} por mês; sucumbência R$ ${v("sucumbencia")} por mês (CBS, IBS e ISS ${v("sucIva") === "nao" ? "não considerados" : "considerados"}); despesas R$ ${v("despesas")} (R$ ${v("despesasCredito")} com crédito); ISS do autônomo ${v("issAutonomo")}%; ${soc}; custo da sociedade R$ ${v("custoSociedade")}; ${iss}${v("issModo") === "fixo" ? " por profissional" : ""}.`;
  }
}

async function iniciar() {
  $("btn-imprimir").addEventListener("click", () => { relatorio(); window.print(); });
  window.addEventListener("beforeprint", relatorio);
  if (GRATUITA) { $("gate").hidden = true; $("conteudo").inert = false; $("licenca-info").hidden = true; return; }
  $("gate-ativar").addEventListener("click", ativar);
  $("gate-chave").addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) ativar(); });
  $("li-sair").addEventListener("click", () => {
    if (!confirm("Remover a licença deste navegador? Será preciso colar a chave de novo.")) return;
    guarda.del(GUARDA); $("gate-chave").value = ""; bloquear("");
  });

  // Chega pelo link da compra (?chave=...): preenche a chave
  let daUrl = null;
  try { daUrl = new URLSearchParams(location.search).get("chave"); } catch (_) {}
  const salva = guarda.get(GUARDA);
  if (salva && guarda.get(ACEITE) && !daUrl) {
    try { liberar(await verificar(salva)); return; }
    catch (e) { guarda.del(GUARDA); bloquear(MSG[e.code] || MSG.formato); return; }
  }
  if (daUrl) $("gate-chave").value = daUrl;
  bloquear("");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
